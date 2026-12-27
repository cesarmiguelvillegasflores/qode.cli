# What windows.ts cannot do from Node. It reads questions from the input, one per
# line, and answers each with a line of JSON. It ends when the input is closed.
# ASCII only: Windows PowerShell 5.1 reads this file with the system's encoding.
# The C# is version 5, the one it ships. 64 bits only, like Node.
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class ProcessList
{
    [DllImport("ntdll.dll")]
    static extern int NtQuerySystemInformation(int infoClass, IntPtr data, int size, out int needed);
    [DllImport("ntdll.dll")]
    static extern int NtQueryInformationProcess(IntPtr process, int infoClass, IntPtr data, int size, out int read);
    [DllImport("ntdll.dll")]
    static extern int NtSuspendProcess(IntPtr process);
    [DllImport("ntdll.dll")]
    static extern int NtResumeProcess(IntPtr process);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr OpenProcess(int access, bool inherit, int pid);
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr process);
    [DllImport("kernel32.dll")]
    static extern bool TerminateProcess(IntPtr process, int exitCode);
    [DllImport("kernel32.dll")]
    static extern bool ReadProcessMemory(IntPtr process, IntPtr address, byte[] data, IntPtr size, out IntPtr read);

    const int TERMINATE = 0x0001, SUSPEND = 0x0800, READ = 0x0400 | 0x0010;
    const int TOO_SMALL = unchecked((int)0xC0000004);
    const int NOT_FOUND = 87;
    const long EPOCH_1970 = 116444736000000000L;
    const int CAP = 1 << 20;

    sealed class Row { public int Pid; public int Parent; public long Start; public bool Paused; }

    // A process's environment does not change: read once. Empty if it is not one of ours.
    static readonly Dictionary<string, string> environments = new Dictionary<string, string>();

    public static string Answer(string question)
    {
        string[] parts = question.Split(' ');
        switch (parts[0])
        {
            case "statuses": return Json(ReadRows());
            case "marked": return Marked();
            case "commands": return Commands(parts);
            case "stop": return Act(parts[1], SUSPEND, delegate(IntPtr p) { return NtSuspendProcess(p) >= 0; });
            case "resume": return Act(parts[1], SUSPEND, delegate(IntPtr p) { return NtResumeProcess(p) >= 0; });
            case "kill": return Act(parts[1], TERMINATE, delegate(IntPtr p) { return TerminateProcess(p, 1); });
        }
        return "null";
    }

    static string Act(string pid, int access, Func<IntPtr, bool> action)
    {
        IntPtr process = OpenProcess(access, false, int.Parse(pid));
        if (process == IntPtr.Zero)
        {
            // Being gone already is not a failure.
            return Marshal.GetLastWin32Error() == NOT_FOUND ? "true" : "false";
        }
        try { return action(process) ? "true" : "false"; }
        finally { CloseHandle(process); }
    }

    // SYSTEM_PROCESS_INFORMATION, each followed by its SYSTEM_THREAD_INFORMATION.
    static List<Row> ReadRows()
    {
        int size = 1 << 20;
        while (true)
        {
            IntPtr data = Marshal.AllocHGlobal(size);
            try
            {
                int needed;
                int result = NtQuerySystemInformation(5, data, size, out needed);
                if (result == TOO_SMALL) { size = Math.Max(size * 2, needed + 65536); continue; }
                if (result < 0) { throw new InvalidOperationException("NtQuerySystemInformation " + result); }
                List<Row> rows = new List<Row>();
                for (long entry = data.ToInt64(); ; )
                {
                    IntPtr p = new IntPtr(entry);
                    Row row = new Row();
                    row.Pid = (int)Marshal.ReadInt64(p, 0x50);
                    row.Parent = (int)Marshal.ReadInt64(p, 0x58);
                    row.Start = (Marshal.ReadInt64(p, 0x20) - EPOCH_1970) / 10000;
                    int threads = Marshal.ReadInt32(p, 4);
                    row.Paused = threads > 0;
                    for (int i = 0; i < threads && row.Paused; i++)
                    {
                        // Waiting, and because it is suspended.
                        int thread = 0x100 + i * 0x50;
                        row.Paused = Marshal.ReadInt32(p, thread + 0x44) == 5 && Marshal.ReadInt32(p, thread + 0x48) == 5;
                    }
                    if (row.Pid > 4) { rows.Add(row); }
                    int next = Marshal.ReadInt32(p, 0);
                    if (next == 0) { return rows; }
                    entry += next;
                }
            }
            finally { Marshal.FreeHGlobal(data); }
        }
    }

    static string Marked()
    {
        List<Row> rows = ReadRows();
        Dictionary<string, bool> alive = new Dictionary<string, bool>();
        StringBuilder marks = new StringBuilder();
        foreach (Row row in rows)
        {
            string key = row.Pid + ":" + row.Start;
            alive[key] = true;
            string environment;
            if (!environments.TryGetValue(key, out environment))
            {
                environment = Environment(row.Pid);
                // The rest are neither kept nor sent from here: they can hold secrets.
                environment = environment.IndexOf("QODE_PROCESS=", StringComparison.Ordinal) < 0 ? "" : OnlyMarks(environment);
                environments[key] = environment;
            }
            if (environment.Length > 0)
            {
                if (marks.Length > 0) { marks.Append(','); }
                marks.Append('[').Append(row.Pid).Append(',').Append(Quoted(environment)).Append(']');
            }
        }
        foreach (string key in new List<string>(environments.Keys))
        {
            if (!alive.ContainsKey(key)) { environments.Remove(key); }
        }
        return "[" + Json(rows) + ",[" + marks + "]]";
    }

    static string OnlyMarks(string environment)
    {
        List<string> ours = new List<string>();
        foreach (string variable in environment.Split('\0'))
        {
            if (variable.StartsWith("QODE_", StringComparison.Ordinal) || variable.StartsWith("PI_SESSION_ID=", StringComparison.Ordinal))
            {
                ours.Add(variable);
            }
        }
        return string.Join("\0", ours.ToArray());
    }

    static string Commands(string[] parts)
    {
        StringBuilder output = new StringBuilder("[");
        for (int i = 1; i < parts.Length; i++)
        {
            string command = WithParameters(int.Parse(parts[i]), delegate(IntPtr process, long parameters)
            {
                // CommandLine: a UNICODE_STRING.
                byte[] text = Memory(process, parameters + 0x70, 16);
                return Encoding.Unicode.GetString(Memory(process, BitConverter.ToInt64(text, 8), BitConverter.ToUInt16(text, 0)));
            });
            output.Append(i > 1 ? ",[" : "[").Append(parts[i]).Append(',').Append(Quoted(command)).Append(']');
        }
        return output.Append(']').ToString();
    }

    static string Environment(int pid)
    {
        return WithParameters(pid, delegate(IntPtr process, long parameters)
        {
            long address = BitConverter.ToInt64(Memory(process, parameters + 0x80, 8), 0);
            long size = BitConverter.ToInt64(Memory(process, parameters + 0x3F0, 8), 0);
            return Encoding.Unicode.GetString(Memory(process, address, (int)Math.Min(size, CAP)));
        });
    }

    // What it was given at startup: PEB -> RTL_USER_PROCESS_PARAMETERS. Empty if it cannot be read.
    static string WithParameters(int pid, Func<IntPtr, long, string> reader)
    {
        IntPtr process = OpenProcess(READ, false, pid);
        if (process == IntPtr.Zero) { return ""; }
        IntPtr basic = Marshal.AllocHGlobal(48);
        try
        {
            int read;
            if (NtQueryInformationProcess(process, 0, basic, 48, out read) < 0) { return ""; }
            long peb = Marshal.ReadInt64(basic, 8);
            return reader(process, BitConverter.ToInt64(Memory(process, peb + 0x20, 8), 0));
        }
        catch (InvalidOperationException) { return ""; }
        finally
        {
            Marshal.FreeHGlobal(basic);
            CloseHandle(process);
        }
    }

    static byte[] Memory(IntPtr process, long address, int size)
    {
        byte[] data = new byte[size];
        IntPtr read;
        if (address == 0 || !ReadProcessMemory(process, new IntPtr(address), data, new IntPtr(size), out read))
        {
            throw new InvalidOperationException("ReadProcessMemory");
        }
        return data;
    }

    static string Json(List<Row> rows)
    {
        StringBuilder output = new StringBuilder("[");
        foreach (Row row in rows)
        {
            if (output.Length > 1) { output.Append(','); }
            output.Append('[').Append(row.Pid).Append(',').Append(row.Parent).Append(',').Append(row.Start)
                .Append(row.Paused ? ",true]" : ",false]");
        }
        return output.Append(']').ToString();
    }

    // All in ASCII, so it does not depend on the console's encoding.
    public static string Quoted(string text)
    {
        StringBuilder output = new StringBuilder("\"");
        foreach (char letter in text)
        {
            if (letter < ' ' || letter > '~' || letter == '"' || letter == '\\') { output.Append("\\u").Append(((int)letter).ToString("x4")); }
            else { output.Append(letter); }
        }
        return output.Append('"').ToString();
    }
}
'@

while ($null -ne ($question = [Console]::In.ReadLine())) {
    try { $reply = [ProcessList]::Answer($question) } catch { $reply = 'null' }
    [Console]::Out.WriteLine($reply)
    [Console]::Out.Flush()
}

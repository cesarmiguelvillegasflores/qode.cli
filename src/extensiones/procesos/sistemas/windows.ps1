# Lo que windows.ts no puede hacer desde Node. Lee preguntas por la entrada, una por
# linea, y contesta a cada una con una linea de JSON. Acaba cuando se cierra la entrada.
# Sin tildes: Windows PowerShell 5.1 lee este archivo con la codificacion del sistema.
# El C# es version 5, la que trae. Solo 64 bits, como Node.
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class Procesos
{
    [DllImport("ntdll.dll")]
    static extern int NtQuerySystemInformation(int clase, IntPtr datos, int tamano, out int hace_falta);
    [DllImport("ntdll.dll")]
    static extern int NtQueryInformationProcess(IntPtr proceso, int clase, IntPtr datos, int tamano, out int leido);
    [DllImport("ntdll.dll")]
    static extern int NtSuspendProcess(IntPtr proceso);
    [DllImport("ntdll.dll")]
    static extern int NtResumeProcess(IntPtr proceso);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr OpenProcess(int permisos, bool heredar, int pid);
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr proceso);
    [DllImport("kernel32.dll")]
    static extern bool TerminateProcess(IntPtr proceso, int codigo);
    [DllImport("kernel32.dll")]
    static extern bool ReadProcessMemory(IntPtr proceso, IntPtr donde, byte[] datos, IntPtr tamano, out IntPtr leido);

    const int TERMINAR = 0x0001, PARAR = 0x0800, LEER = 0x0400 | 0x0010;
    const int NO_CABE = unchecked((int)0xC0000004);
    const int NO_ESTA = 87;
    const long EN_1970 = 116444736000000000L;
    const int TOPE = 1 << 20;

    sealed class Fila { public int Pid; public int Padre; public long Inicio; public bool Pausado; }

    // El entorno de un proceso no cambia: se lee una vez. Vacio si no es de los nuestros.
    static readonly Dictionary<string, string> entornos = new Dictionary<string, string>();

    public static string Contestar(string pregunta)
    {
        string[] partes = pregunta.Split(' ');
        switch (partes[0])
        {
            case "estados": return Json(Leer());
            case "marcados": return Marcados();
            case "ordenes": return Ordenes(partes);
            case "parar": return Hacer(partes[1], PARAR, delegate(IntPtr p) { return NtSuspendProcess(p) >= 0; });
            case "seguir": return Hacer(partes[1], PARAR, delegate(IntPtr p) { return NtResumeProcess(p) >= 0; });
            case "matar": return Hacer(partes[1], TERMINAR, delegate(IntPtr p) { return TerminateProcess(p, 1); });
        }
        return "null";
    }

    static string Hacer(string pid, int permisos, Func<IntPtr, bool> hacer)
    {
        IntPtr proceso = OpenProcess(permisos, false, int.Parse(pid));
        if (proceso == IntPtr.Zero)
        {
            // Que ya no este no es un fallo.
            return Marshal.GetLastWin32Error() == NO_ESTA ? "true" : "false";
        }
        try { return hacer(proceso) ? "true" : "false"; }
        finally { CloseHandle(proceso); }
    }

    // SYSTEM_PROCESS_INFORMATION, y detras de cada uno sus SYSTEM_THREAD_INFORMATION.
    static List<Fila> Leer()
    {
        int tamano = 1 << 20;
        while (true)
        {
            IntPtr datos = Marshal.AllocHGlobal(tamano);
            try
            {
                int hace_falta;
                int resultado = NtQuerySystemInformation(5, datos, tamano, out hace_falta);
                if (resultado == NO_CABE) { tamano = Math.Max(tamano * 2, hace_falta + 65536); continue; }
                if (resultado < 0) { throw new InvalidOperationException("NtQuerySystemInformation " + resultado); }
                List<Fila> filas = new List<Fila>();
                for (long uno = datos.ToInt64(); ; )
                {
                    IntPtr p = new IntPtr(uno);
                    Fila fila = new Fila();
                    fila.Pid = (int)Marshal.ReadInt64(p, 0x50);
                    fila.Padre = (int)Marshal.ReadInt64(p, 0x58);
                    fila.Inicio = (Marshal.ReadInt64(p, 0x20) - EN_1970) / 10000;
                    int hilos = Marshal.ReadInt32(p, 4);
                    fila.Pausado = hilos > 0;
                    for (int i = 0; i < hilos && fila.Pausado; i++)
                    {
                        // Esperando, y por estar suspendido.
                        int hilo = 0x100 + i * 0x50;
                        fila.Pausado = Marshal.ReadInt32(p, hilo + 0x44) == 5 && Marshal.ReadInt32(p, hilo + 0x48) == 5;
                    }
                    if (fila.Pid > 4) { filas.Add(fila); }
                    int siguiente = Marshal.ReadInt32(p, 0);
                    if (siguiente == 0) { return filas; }
                    uno += siguiente;
                }
            }
            finally { Marshal.FreeHGlobal(datos); }
        }
    }

    static string Marcados()
    {
        List<Fila> filas = Leer();
        Dictionary<string, bool> vivos = new Dictionary<string, bool>();
        StringBuilder marcas = new StringBuilder();
        foreach (Fila fila in filas)
        {
            string clave = fila.Pid + ":" + fila.Inicio;
            vivos[clave] = true;
            string entorno;
            if (!entornos.TryGetValue(clave, out entorno))
            {
                entorno = Entorno(fila.Pid);
                // Los demas no se guardan ni salen de aqui: pueden llevar claves.
                entorno = entorno.IndexOf("QODE_PROCESO=", StringComparison.Ordinal) < 0 ? "" : SoloMarcas(entorno);
                entornos[clave] = entorno;
            }
            if (entorno.Length > 0)
            {
                if (marcas.Length > 0) { marcas.Append(','); }
                marcas.Append('[').Append(fila.Pid).Append(',').Append(Texto(entorno)).Append(']');
            }
        }
        foreach (string clave in new List<string>(entornos.Keys))
        {
            if (!vivos.ContainsKey(clave)) { entornos.Remove(clave); }
        }
        return "[" + Json(filas) + ",[" + marcas + "]]";
    }

    static string SoloMarcas(string entorno)
    {
        List<string> suyas = new List<string>();
        foreach (string variable in entorno.Split('\0'))
        {
            if (variable.StartsWith("QODE_", StringComparison.Ordinal) || variable.StartsWith("PI_SESSION_ID=", StringComparison.Ordinal))
            {
                suyas.Add(variable);
            }
        }
        return string.Join("\0", suyas.ToArray());
    }

    static string Ordenes(string[] partes)
    {
        StringBuilder salida = new StringBuilder("[");
        for (int i = 1; i < partes.Length; i++)
        {
            string orden = ConParametros(int.Parse(partes[i]), delegate(IntPtr proceso, long parametros)
            {
                // CommandLine: un UNICODE_STRING.
                byte[] texto = Memoria(proceso, parametros + 0x70, 16);
                return Encoding.Unicode.GetString(Memoria(proceso, BitConverter.ToInt64(texto, 8), BitConverter.ToUInt16(texto, 0)));
            });
            salida.Append(i > 1 ? ",[" : "[").Append(partes[i]).Append(',').Append(Texto(orden)).Append(']');
        }
        return salida.Append(']').ToString();
    }

    static string Entorno(int pid)
    {
        return ConParametros(pid, delegate(IntPtr proceso, long parametros)
        {
            long donde = BitConverter.ToInt64(Memoria(proceso, parametros + 0x80, 8), 0);
            long tamano = BitConverter.ToInt64(Memoria(proceso, parametros + 0x3F0, 8), 0);
            return Encoding.Unicode.GetString(Memoria(proceso, donde, (int)Math.Min(tamano, TOPE)));
        });
    }

    // Lo que se le dio al arrancar: PEB -> RTL_USER_PROCESS_PARAMETERS. Vacio si no deja mirar.
    static string ConParametros(int pid, Func<IntPtr, long, string> leer)
    {
        IntPtr proceso = OpenProcess(LEER, false, pid);
        if (proceso == IntPtr.Zero) { return ""; }
        IntPtr basico = Marshal.AllocHGlobal(48);
        try
        {
            int leido;
            if (NtQueryInformationProcess(proceso, 0, basico, 48, out leido) < 0) { return ""; }
            long peb = Marshal.ReadInt64(basico, 8);
            return leer(proceso, BitConverter.ToInt64(Memoria(proceso, peb + 0x20, 8), 0));
        }
        catch (InvalidOperationException) { return ""; }
        finally
        {
            Marshal.FreeHGlobal(basico);
            CloseHandle(proceso);
        }
    }

    static byte[] Memoria(IntPtr proceso, long donde, int tamano)
    {
        byte[] datos = new byte[tamano];
        IntPtr leido;
        if (donde == 0 || !ReadProcessMemory(proceso, new IntPtr(donde), datos, new IntPtr(tamano), out leido))
        {
            throw new InvalidOperationException("ReadProcessMemory");
        }
        return datos;
    }

    static string Json(List<Fila> filas)
    {
        StringBuilder salida = new StringBuilder("[");
        foreach (Fila fila in filas)
        {
            if (salida.Length > 1) { salida.Append(','); }
            salida.Append('[').Append(fila.Pid).Append(',').Append(fila.Padre).Append(',').Append(fila.Inicio)
                .Append(fila.Pausado ? ",true]" : ",false]");
        }
        return salida.Append(']').ToString();
    }

    // Todo en ASCII, para no depender de la codificacion de la consola.
    public static string Texto(string texto)
    {
        StringBuilder salida = new StringBuilder("\"");
        foreach (char letra in texto)
        {
            if (letra < ' ' || letra > '~' || letra == '"' || letra == '\\') { salida.Append("\\u").Append(((int)letra).ToString("x4")); }
            else { salida.Append(letra); }
        }
        return salida.Append('"').ToString();
    }
}
'@

while ($null -ne ($pregunta = [Console]::In.ReadLine())) {
    try { $respuesta = [Procesos]::Contestar($pregunta) } catch { $respuesta = 'null' }
    [Console]::Out.WriteLine($respuesta)
    [Console]::Out.Flush()
}

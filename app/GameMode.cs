// Windows reports exclusive Direct3D or a full-screen foreground window.
// No window titles, executable names or identifiers are logged.
using System;
using System.Runtime.InteropServices;
using System.Threading;

class GameMode {
 [StructLayout(LayoutKind.Sequential)] struct Rect { public int left,top,right,bottom; }
 [StructLayout(LayoutKind.Sequential)] struct Info { public int size; public Rect monitor,work; public int flags; }
 [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int id);
 [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, int flags);
 [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m,ref Info i);
 [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
 [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 static int x,y;
 static bool Active(int parent){
   IntPtr h=GetForegroundWindow();
   int process,state;
   if(h==IntPtr.Zero||h==GetShellWindow()||IsIconic(h))return false;
   GetWindowThreadProcessId(h,out process);
   if(process==parent)return false;
   bool exclusive=SHQueryUserNotificationState(out state)==0&&state==3;
   if(!exclusive&&IsZoomed(h))return false;
   Info info=new Info(); info.size=Marshal.SizeOf(info);
   Rect r;
   if(!GetMonitorInfo(MonitorFromWindow(h,2),ref info)||!GetWindowRect(h,out r))return false;
   Rect m=info.monitor;
   x=(m.left+m.right)/2;y=(m.top+m.bottom)/2;
   return exclusive||r.left==m.left&&r.top==m.top&&r.right==m.right&&r.bottom==m.bottom;
 }
 static void Main(string[] args){
  int parent;
  if(args.Length!=1||!int.TryParse(args[0],out parent))return;
  SetProcessDPIAware();
  string last=null;
  using(var timer=new Timer(delegate {
    try {
      string now=Active(parent)?"1,"+x+","+y:"0";
      if(last!=now){last=now;Console.WriteLine(now);}
    }catch{Environment.Exit(1);}
  },null,0,5000)){Console.ReadLine();}
 }
}

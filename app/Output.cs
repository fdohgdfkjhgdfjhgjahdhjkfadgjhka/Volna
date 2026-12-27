using System;
using System.IO;
using System.Diagnostics;
using System.Text;
using System.Linq;
using System.Runtime.InteropServices;
using Windows.Devices.Enumeration;
using System.Web.Script.Serialization;

// Windows app-specific routing. The two policy contracts share the same method order.
// Interface IDs: EarTrumpet/Interop/MMDeviceAPI/IAudioPolicyConfigFactoryVariantFor21H2 and Downlevel.
class Output {
 [DllImport("combase.dll",CharSet=CharSet.Unicode)] static extern int RoGetActivationFactory(
  [MarshalAs(UnmanagedType.HString)]string name,ref Guid iid,[MarshalAs(UnmanagedType.IInspectable)]out object factory);
 [DllImport("combase.dll",CharSet=CharSet.Unicode)] static extern int WindowsCreateString(string text,int len,out IntPtr str);
 [DllImport("combase.dll")] static extern int WindowsDeleteString(IntPtr str);
 [ComImport,Guid("ab3d4648-e242-459f-b02f-541c70306324"),InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
 interface Policy0{
 void Reserved0(); void Reserved1(); void Reserved2(); void Reserved3(); void Reserved4(); void Reserved5(); void Reserved6(); void Reserved7(); void Reserved8(); void Reserved9(); void Reserved10(); void Reserved11(); void Reserved12(); void Reserved13(); void Reserved14(); void Reserved15(); void Reserved16(); void Reserved17(); void Reserved18();
 [PreserveSig]int Route(uint pid,int flow,int role,IntPtr output);
 [PreserveSig]int Current(uint pid,int flow,int role,[MarshalAs(UnmanagedType.HString)]out string output);
 }
[ComImport,Guid("2a59116d-6c4f-45e0-a74f-707e3fef9258"),InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
 interface Policy1{
 void Reserved0(); void Reserved1(); void Reserved2(); void Reserved3(); void Reserved4(); void Reserved5(); void Reserved6(); void Reserved7(); void Reserved8(); void Reserved9(); void Reserved10(); void Reserved11(); void Reserved12(); void Reserved13(); void Reserved14(); void Reserved15(); void Reserved16(); void Reserved17(); void Reserved18();
 [PreserveSig]int Route(uint pid,int flow,int role,IntPtr output);
 [PreserveSig]int Current(uint pid,int flow,int role,[MarshalAs(UnmanagedType.HString)]out string output);
 }
 [MTAThread] static int Main(string[] args){
  try{
   Console.OutputEncoding=new UTF8Encoding(false);
   var task=DeviceInformation.FindAllAsync(DeviceClass.AudioRender);while(task.Status==Windows.Foundation.AsyncStatus.Started)System.Threading.Thread.Sleep(15);var devices=task.GetResults().Where(x=>x.IsEnabled).Select(x=>new{id=x.Id,label=x.Name}).ToArray();
   if(args.Length==0){Console.WriteLine(new JavaScriptSerializer().Serialize(devices));return 0;}
   uint pid=uint.Parse(args[0]);
   string parent=Process.GetProcessById((int)pid).MainModule.FileName;
   if(!string.Equals(parent,Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"..\..\Volna.exe")),StringComparison.OrdinalIgnoreCase))return 2;
   object factory;
   var type=typeof(Policy0).GUID;
   const string cls="Windows.Media.Internal.AudioPolicyConfig";
   bool modern=RoGetActivationFactory(cls,ref type,out factory)>=0;
   if(!modern){type=typeof(Policy1).GUID;Marshal.ThrowExceptionForHR(RoGetActivationFactory(cls,ref type,out factory));}
   if(args.Length==1){
    string id;
    int hr=modern?((Policy0)factory).Current(pid,0,1,out id):((Policy1)factory).Current(pid,0,1,out id);
    Console.WriteLine(new JavaScriptSerializer().Serialize(new{devices,selected=hr>=0?id:""}));return 0;
   }
   string choice=args[1];
   IntPtr value=IntPtr.Zero;
   if(choice!="default"){
    if(!devices.Any(x=>x.id==choice))return 3;
    Marshal.ThrowExceptionForHR(WindowsCreateString(choice,choice.Length,out value));
   }
   try{
    foreach(int role in new int[]{0,1})Marshal.ThrowExceptionForHR(modern?((Policy0)factory).Route(pid,0,role,value):((Policy1)factory).Route(pid,0,role,value));
   }finally{if(value!=IntPtr.Zero)WindowsDeleteString(value);}
   return 0;
  }catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}
 }
}


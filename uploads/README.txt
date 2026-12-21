Drop files in this folder, then open Uploads in the desk.
The target pulls them from this app. Do not put anything here you would not serve on the VPN.
This folder is the default. A second custom folder can be set on the file transfer page or in Uploads. That path is stored in data/file-host-config.json and is not committed.
To move the default folder, start the desk with OSCP_UPLOADS=/home/kali/exam/files
Opening Uploads fetches linpeas.sh, winPEASx64.exe, accesschk.exe, pspy64, GodPotato-NET4.exe, SharpHound.exe, chisel_agent, chisel_agent.exe, ligolo_agent, and ligolo_agent.exe if they are not already here. accesschk.exe comes from Microsoft Sysinternals at fetch time. SharpHound.exe comes from the SpecterOps SharpHound release zip. They are not committed. The proxy stays the ligolo-ng package on Kali.

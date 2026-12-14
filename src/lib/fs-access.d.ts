// Browser APIs missing from this TypeScript DOM lib.
// Directory handles, getFileHandle, createWritable, and ImageCapture.takePhoto are already declared.

interface ImageCapture {
  grabFrame(): Promise<ImageBitmap>;
}

interface FileSystemHandle {
  queryPermission(descriptor?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission(descriptor?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
}

interface Window {
  showDirectoryPicker(options?: {
    id?: string;
    mode?: "read" | "readwrite";
    startIn?: FileSystemHandle;
  }): Promise<FileSystemDirectoryHandle>;
}

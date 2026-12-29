export function pastedFiles(data: DataTransfer): File[] {
  const files = Array.from(data.files);
  if (!files.length) {
    for (const item of Array.from(data.items)) {
      if (item.kind !== 'file') continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }

  // Spreadsheet cells can include an image preview alongside the copied text.
  if (files.length && files.every(file => file.type.startsWith('image/')) && data.getData('text/plain')) {
    return [];
  }
  return files;
}

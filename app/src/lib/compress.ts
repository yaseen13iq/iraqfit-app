// الويب: نرفع الملف كما هو
export async function prepareImage(uri: string, mime: string) { return { uri, mime }; }
export async function prepareVideo(uri: string, mime: string, _onProgress?: (p: number) => void) { return { uri, mime }; }

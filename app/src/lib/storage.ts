// الويب: المتصفح يدير الكاش بنفسه
export type Cat = 'images' | 'videos' | 'voice' | 'files' | 'other';
export type Usage = Record<Cat, number>;
export async function cacheUsage(): Promise<Usage> { return { images: 0, videos: 0, voice: 0, files: 0, other: 0 }; }
export async function clearCache(_cats?: Cat[]): Promise<void> {}
export const storageSupported = false;

// Strict TypeScript consumers can compile SDK sources without enabling allowJs.
export function browserTick(): Promise<(() => bigint | undefined) | undefined> | undefined;

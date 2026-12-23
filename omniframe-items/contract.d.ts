export declare class InputError extends Error {
  constructor(problem: string, file: string, command: string)
}
export declare function writeAll(files: [file: string, content: string][]): void

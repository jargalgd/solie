/** Only a path on this site may be a «go back to» target: never «//evil.example», a full URL or a backslash trick. */
export const safeNext = (value: string | null | undefined) => (value && /^\/(?!\/)[^\s\\]*$/.test(value) ? value : '/');

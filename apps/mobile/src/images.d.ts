declare module '*.png' {
  const source: import('react-native').ImageSourcePropType;
  export default source;
}

declare module '*.webp' {
  const source: number;
  export default source;
}

const paths = {
  light: "M9 18h6m-5 4h4M8 15a6 6 0 1 1 8 0l-1 1H9zM12 1v1M3 4l2 2m14 0 2-2",
  fan: "M12 10c-4-1-6-4-4-6s6 0 5 6m1 2c2-4 6-5 7-2s-2 5-7 4m-2 0c2 4 0 8-3 7s-3-5 1-8m4-1a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  door: "M3 21h18M6 21V4h12v17M14 13h1",
  rain: "M6 15a4 4 0 0 1-1-8 6 6 0 0 1 11 0 4 4 0 0 1 1 8H6m3 3-1 3m5-3-1 3m5-3-1 3",
  dark: "M21 14a9 9 0 1 1-11-11 8 8 0 0 0 11 11Z",
  temperature: "M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Zm3-7v10m0 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm3-4a4 4 0 0 1 0 8",
} as const;

export function DeviceIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}

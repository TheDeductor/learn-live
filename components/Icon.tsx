const PATHS = {
  plus: "M12 4.6 C12.2 9 11.8 15 12.1 19.4 M4.6 12.2 C9 11.8 15 12.2 19.4 11.9",
  back: "M20.5 12.1 C15 12.6 10 11.7 4 12.2 M10 5.9 C8 8.5 6 10.3 3.6 12 C6 13.7 8 15.7 9.5 18.3",
  hand: "M7.6 13 V6.4 C7.6 4.5 10.2 4.5 10.2 6.4 V11 V4.5 C10.2 2.6 12.9 2.6 12.9 4.5 V11 V5.6 C12.9 3.8 15.5 3.8 15.5 5.6 V12 V8.4 C15.5 6.7 18 6.7 18 8.4 V14.6 C18 19 15.5 21.3 12.2 21.3 C9 21.3 7.7 19.7 6.3 17 L4.2 13.4 C3.3 11.7 5.5 10.6 6.5 12 Z",
  teach: "M4 5.2 L20 4.9 L20.2 15.2 L13 15.4 L8.6 19.6 L8.7 15.5 L3.9 15.6 Z M8 9 H16 M8 12 H13",
  pencil: "M4.5 19.7 L5.4 15.3 L16 4.6 L19.5 8 L8.8 18.8 Z M13.7 7 L17.2 10.4",
  exam: "M6 3.2 L18.2 3 L18.4 20.9 L5.9 21 Z M9 8 H15 M9 12 H15 M9 16 H12.5",
  notes: "M12 3.6 V14.4 M7.8 10.4 L12 14.7 L16.2 10.3 M4.2 15.6 V20 L19.8 20.2 V15.5",
  sliders: "M4 7.2 H10 M15 7 H20 M4 16.8 H8 M13.4 17 H20 M12.5 4.7 A2.5 2.5 0 1 1 12.4 9.7 A2.5 2.5 0 0 1 12.5 4.7 Z M10.7 14.4 A2.5 2.5 0 1 1 10.6 19.4 A2.5 2.5 0 0 1 10.7 14.4 Z",
  send: "M3.8 11.3 L20.2 4.2 L15.3 19.8 L11 13.5 Z M11 13.5 L20.2 4.2",
  star: "M12 3.5 L14.5 9 L20.5 9.7 L16.1 13.7 L17.3 19.7 L12 16.7 L6.7 19.7 L7.9 13.7 L3.5 9.7 L9.5 9 Z",
} as const;

/** Small ink drawings for buttons. They always sit beside words, so they are hidden from screen readers. */
export default function Icon({ name, className }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ flex: "none" }}>
      <path d={PATHS[name]} />
    </svg>
  );
}

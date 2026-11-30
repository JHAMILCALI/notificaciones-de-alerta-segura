import type { SVGProps } from 'react'

type IconName = 'bell' | 'shield' | 'check' | 'search' | 'pin' | 'layers' | 'file' | 'lock' | 'flask' | 'link' | 'clock' | 'menu' | 'close' | 'globe' | 'arrow' | 'cloud' | 'fire' | 'activity'

const paths: Record<IconName, React.ReactNode> = {
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
  shield: <><path d="m12 22 1.6-.6C19 19.4 21 15.8 21 10V5l-9-3-9 3v5c0 5.8 2 9.4 7.4 11.4L12 22Z" /><path d="m8.4 12 2.4 2.4 4.9-5" /></>,
  check: <path d="m4 12 5 5L20 6" />,
  search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
  pin: <><path d="M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.4" /></>,
  layers: <><path d="m12 2 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 17l9 5 9-5" /></>,
  file: <><path d="M6 2h8l5 5v15H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" /><path d="M14 2v5h5M8 12h7M8 16h7" /></>,
  lock: <><rect x="5" y="10" width="14" height="12" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 15v3" /></>,
  flask: <><path d="M9 2h6M10 2v7L4.5 18a2.5 2.5 0 0 0 2.1 4h10.8a2.5 2.5 0 0 0 2.1-4L14 9V2M7 17h10" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.1 0l2-2A5 5 0 0 0 12 3.9l-1.1 1.2" /><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.2" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  close: <path d="M5 5l14 14M19 5 5 19" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c-3 3-3 15 0 18M12 3c3 3 3 15 0 18" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  cloud: <><path d="M20 17a4 4 0 0 0-1-7.9 7 7 0 0 0-13.3 2A3.5 3.5 0 0 0 7.5 18H19" /><path d="m9 19-1 2m5-2-1 2m5-2-1 2" /></>,
  fire: <path d="M12 22c5 0 8-3.3 8-7.3 0-2.8-1.5-4.7-3.5-6.7.1 3-1.4 4.2-2.7 4.4C14.9 8.8 13.2 5 10 2c.2 3.6-1.3 5.7-3 7.6C5.2 11.7 4 13.1 4 15.5 4 19.2 7.2 22 12 22Z" />,
  activity: <><path d="M3 12h4l3-7 4 14 3-7h4" /></>,
}

export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>{paths[name]}</svg>
}

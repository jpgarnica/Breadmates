// Small inline SVG icons (stroke style). No icon library needed.
const base = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const make = (children) =>
  function Icon({ size = 24, ...rest }) {
    return (
      <svg {...base} width={size} height={size} {...rest}>
        {children}
      </svg>
    )
  }

export const HomeIcon = make(<><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10.5V20h13v-9.5" /></>)
export const ListIcon = make(<><path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></>)
export const PlusIcon = make(<path d="M12 5v14M5 12h14" strokeWidth="2.6" />)
export const CartIcon = make(<><path d="M3 4h2.5l2 11h10.5l2-8H7" /><circle cx="9.5" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /></>)
export const MenuIcon = make(<><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></>)
export const TypeIcon = make(<><rect x="3" y="6" width="18" height="12" rx="3" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></>)
export const ScanIcon = make(<><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M8 12h8" /></>)
export const PencilIcon = make(<><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3Z" /><path d="m14.5 7.5 3 3" /></>)
export const BellIcon = make(<><path d="M6 17V11a6 6 0 1 1 12 0v6l1.5 2h-15L6 17Z" /><path d="M10 21h4" /></>)
export const VoteIcon = make(<><rect x="4" y="3" width="16" height="18" rx="3" /><path d="m8.5 12 2.5 2.5L16 9.5" /></>)
export const PiggyIcon = make(<><path d="M19 11.5c0-3-3-5-7-5s-7 2-7 5c0 1.8 1 3.1 2.5 4V19h3v-1.5h3V19h3v-3.5c1.5-.9 2.5-2.200 2.500-4Z" /><path d="M15.500 10.500h.01" strokeWidth="3" /></>)
export const ReceiptIcon = make(<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6M9 12h6" /></>)
export const ChevronIcon = make(<path d="m9 6 6 6-6 6" />)
export const LogoutIcon = make(<><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="m15 8 4 4-4 4M19 12H9" /></>)
export const BoltIcon = make(<path d="M13 3 5 13.500h6L10 21l8-10.500h-6L13 3Z" />)
export const ForkIcon = make(<><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10" /><path d="M16 21V3c-2 1.500-3 4-3 7 0 1.500 1 2.500 3 2.500" /></>)
export const TagIcon = make(<><path d="M3 12V4h8l10 10-8 8L3 12Z" /><circle cx="7.500" cy="8.500" r="1.200" /></>)
export const SparkleIcon = make(<><path d="M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800L12 3Z" /><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z" /></>)
export const CameraIcon = make(<><path d="M4 8h3l1.500-2.500h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.500" /></>)
export const CheckIcon = make(<path d="m5 12.500 4.500 4.500L19 7.500" strokeWidth="2.600" />)
export const CalendarIcon = make(<><rect x="3.500" y="5" width="17" height="15" rx="3" /><path d="M3.500 10h17M8 3v4M16 3v4" /></>)
export const UploadIcon = make(<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></>)
export const TrashIcon = make(<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></>)
export const ArrowRightIcon = make(<path d="M5 12h14M13 6l6 6-6 6" />)
export const GripIcon = make(<><circle cx="9" cy="6" r="1.4" /><circle cx="15" cy="6" r="1.4" /><circle cx="9" cy="12" r="1.4" /><circle cx="15" cy="12" r="1.4" /><circle cx="9" cy="18" r="1.4" /><circle cx="15" cy="18" r="1.4" /></>)
export const UserMinusIcon = make(<><circle cx="9" cy="8" r="3.500" /><path d="M3 20c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500M16 9h6" /></>)
export const DollarIcon = make(<><circle cx="12" cy="12" r="9" /><path d="M14.500 9.200c-.4-.9-1.400-1.400-2.500-1.400-1.500 0-2.500.8-2.500 1.900s1 1.600 2.500 2 2.500.9 2.500 2.100-1 2-2.500 2c-1.200 0-2.200-.5-2.600-1.500M12 6.500v1.300M12 16.200v1.300" /></>)
export const SplitIcon = make(<><path d="M12 3v6M12 9 6 15v6M12 9l6 6v6" /></>)
export const FlagIcon = make(<><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></>)

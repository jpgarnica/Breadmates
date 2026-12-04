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

export const HomeIcon = make(<><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></>)
export const ListIcon = make(<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />)
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />)
export const CartIcon = make(<><circle cx="9" cy="20" r="1.4" /><circle cx="18" cy="20" r="1.4" /><path d="M2 3h3l2.6 12.4a1 1 0 001 .8h9.2a1 1 0 001-.8L21 8H6" /></>)
export const MenuIcon = make(<><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></>)
export const TypeIcon = make(<><rect x="3" y="6" width="18" height="12" rx="3" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></>)
export const ScanIcon = make(<><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M8 12h8" /></>)
export const PencilIcon = make(<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>)
export const BellIcon = make(<><path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z" /><path d="M10 21h4" /></>)
export const VoteIcon = make(<><rect x="4" y="3" width="16" height="18" rx="3" /><path d="m8.5 12 2.5 2.5L16 9.5" /></>)
export const PiggyIcon = make(<><path d="M19 11.5c0-3-3-5-7-5s-7 2-7 5c0 1.8 1 3.1 2.5 4V19h3v-1.5h3V19h3v-3.5c1.5-.9 2.5-2.200 2.500-4Z" /><path d="M15.500 10.500h.01" strokeWidth="3" /></>)
export const ReceiptIcon = make(<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6M9 12h6" /></>)
export const ChevronIcon = make(<path d="M9 5l7 7-7 7" />)
export const LogoutIcon = make(<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9" />)
export const BoltIcon = make(<path d="M13 3L5 13h6l-1 8 8-10h-6z" />)
export const ForkIcon = make(<path d="M7 3v8M5 3v5a2 2 0 004 0V3M7 11v10M17 3c-2 2-3 5-3 8h3v10" />)
export const TagIcon = make(<><path d="M3 6c6-3 12-3 18 0L12 21z" /><circle cx="11" cy="10" r="1" /><circle cx="14" cy="13" r="1" /></>)
export const SparkleIcon = make(<><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" /></>)
export const CameraIcon = make(<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>)
export const CheckIcon = make(<path d="m5 12.500 4.500 4.500L19 7.500" strokeWidth="2.600" />)
export const CalendarIcon = make(<><rect x="3.500" y="5" width="17" height="15" rx="3" /><path d="M3.500 10h17M8 3v4M16 3v4" /></>)
export const UploadIcon = make(<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></>)
export const TrashIcon = make(<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></>)
export const ArrowRightIcon = make(<path d="M5 12h14M13 6l6 6-6 6" />)
export const GripIcon = make(<><circle cx="9" cy="6" r="1.4" fill="currentColor" /><circle cx="9" cy="12" r="1.4" fill="currentColor" /><circle cx="9" cy="18" r="1.4" fill="currentColor" /><circle cx="15" cy="6" r="1.4" fill="currentColor" /><circle cx="15" cy="12" r="1.4" fill="currentColor" /><circle cx="15" cy="18" r="1.4" fill="currentColor" /></>)
export const UserMinusIcon = make(<><circle cx="9" cy="8" r="3.500" /><path d="M3 20c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500M16 9h6" /></>)
export const DollarIcon = make(<><circle cx="12" cy="12" r="9" /><path d="M14.500 9.200c-.4-.9-1.400-1.400-2.500-1.400-1.500 0-2.500.8-2.500 1.900s1 1.600 2.500 2 2.500.9 2.500 2.100-1 2-2.500 2c-1.200 0-2.200-.5-2.600-1.500M12 6.500v1.300M12 16.200v1.300" /></>)
export const SplitIcon = make(<><path d="M12 3v6M12 9 6 15v6M12 9l6 6v6" /></>)
export const FlagIcon = make(<><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></>)
export const SlidersIcon = make(<><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>)
export const ChevronLeftIcon = make(<path d="M15 5l-7 7 7 7" />)
export const ChevronDownIcon = make(<path d="M6 9l6 6 6-6" />)
export const CloseIcon = make(<path d="M6 6l12 12M18 6L6 18" />)
export const DollarCircleIcon = make(<><circle cx="12" cy="12" r="9" /><path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.4 0-2.5.7-2.5 1.9 0 2.6 5 1.3 5 3.9 0 1.2-1.1 2-2.5 2-1.2 0-2.1-.5-2.6-1.4M12 6.5V8M12 16v1.5" /></>)
export const WifiIcon = make(<><path d="M2 9a15 15 0 0120 0M5.5 12.5a10 10 0 0113 0M9 16a5 5 0 016 0" /><circle cx="12" cy="19.5" r="1" /></>)
export const SprayIcon = make(<><path d="M9 3h5v4H9zM8 7h7l1 4v10H7V11z" /><path d="M17 5h3M17 8h3" /></>)
export const BagIcon = make(<><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 016 0v2" /></>)
export const PeopleIcon = make(<><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 19c0-3 3-5 6-5s6 2 6 5M16 14c3 0 5 1.5 5 4" /></>)
export const ChatIcon = make(<path d="M4 5h16v11H9l-4 3.500V16H4z" />)
export const SendIcon = make(<path d="M4 12 20 4l-4 16-4.500-6.500z M11.500 13.500 20 4" />)

export const CardIcon = make(<><rect x="3" y="5.5" width="18" height="13" rx="3" /><path d="M3 10h18M7 15h3" /></>)

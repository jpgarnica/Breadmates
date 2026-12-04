import { forwardRef } from 'react'

// The scrolling area of a screen. Content ends well above the floating tab bar (112px of bottom padding).
const Scroll = forwardRef(function Scroll({ className = '', children, bare = false, ...rest }, ref) {
  return (
    <div ref={ref} className={`scroll ${bare ? 'bare' : ''} ${className}`} {...rest}>
      {children}
    </div>
  )
})
export default Scroll

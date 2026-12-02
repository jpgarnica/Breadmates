// On a laptop or projector, the whole app sits inside a centered phone-shaped frame.
// On a real phone (narrow screen) there is no frame and the app fills the screen. All of this is in CSS (src/styles/shell.css).
export default function DeviceFrame({ children }) {
  return (
    <div className="device">
      <div className="device-content">{children}</div>
    </div>
  )
}

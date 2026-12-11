import { buttonClasses } from './buttonStyles.js'

export function Button({ variant, size, className, type = 'button', icon: Icon, children, ...props }) {
  return (
    <button type={type} className={buttonClasses({ variant, size, className })} {...props}>
      {Icon && <Icon size={16} aria-hidden="true" />}
      {children}
    </button>
  )
}

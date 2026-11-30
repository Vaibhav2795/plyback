import type { AnchorHTMLAttributes, ButtonHTMLAttributes, Ref } from 'react';
import { cx } from './cx';
import styles from './Button.module.css';

interface Look {
  variant?: 'default' | 'primary';
  size?: 'normal' | 'compact' | 'small' | 'mini' | 'tiny';
}
const classesFor = ({ variant = 'default', size = 'normal' }: Look, extra?: string) =>
  cx(styles.button, variant === 'primary' && styles.primary, size !== 'normal' && styles[size], extra);

export function Button({
  variant,
  size,
  className,
  type = 'button',
  ref,
  ...rest
}: Look & ButtonHTMLAttributes<HTMLButtonElement> & { ref?: Ref<HTMLButtonElement> }) {
  return <button ref={ref} type={type} className={classesFor({ variant, size }, className)} {...rest} />;
}

/** A link that looks like a button. */
export function ButtonLink({ variant, size, className, ...rest }: Look & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={classesFor({ variant, size }, className)} {...rest} />;
}

/** An unboxed, muted text button. */
export function TextButton({ className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={cx(styles.textButton, className)} {...rest} />;
}

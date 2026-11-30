import type { InputHTMLAttributes, Ref, SelectHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './Field.module.css';

export function Input({ className, ref, ...rest }: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input ref={ref} className={cx(styles.field, className)} {...rest} />;
}

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx(styles.field, className)} {...rest} />;
}

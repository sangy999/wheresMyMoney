import { ReactNode, useId } from 'react';

interface TooltipProps {
  text: string;
  children: ReactNode;
  help?: boolean;
  block?: boolean;
  placement?: 'top' | 'bottom';
  align?: 'start' | 'end';
}

export default function Tooltip({
  text,
  children,
  help = false,
  block = false,
  placement = 'top',
  align = 'start',
}: TooltipProps) {
  const id = useId();

  if (!text) {
    return <>{children}</>;
  }

  const className = [
    'tooltip',
    help ? 'tooltip-help' : '',
    block ? 'tooltip-block' : '',
    placement === 'bottom' ? 'tooltip-bottom' : '',
    align === 'end' ? 'tooltip-end' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={className}>
      <span
        className="tooltip-target"
        tabIndex={help ? 0 : undefined}
        aria-describedby={id}
      >
        {children}
      </span>
      <span className="tooltip-bubble" id={id} role="tooltip">
        {text}
      </span>
    </span>
  );
}

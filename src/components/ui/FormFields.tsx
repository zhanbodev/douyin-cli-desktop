import * as Select from '@radix-ui/react-select';
import { useEffect, useId, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { Icon } from './ui';

interface FieldProps {
  label: string;
  className?: string;
}

function FieldLayout({ label, className, id, children }: FieldProps & { id: string; children: ReactNode }) {
  return <div className={className ? `field ${className}` : 'field'}>
    <label id={`${id}-label`} htmlFor={id}>{label}</label>
    {children}
  </div>;
}

type InputProps = FieldProps & Omit<ComponentPropsWithoutRef<'input'>, 'id' | 'className'> & { leadingIcon?: ReactNode };

export function InputField({ label, className, leadingIcon, ...input }: InputProps) {
  const id = useId();
  const control = <input {...input} id={id} className="form-control" />;
  return <FieldLayout label={label} className={className} id={id}>
    {leadingIcon ? <div className="input-wrap"><span className="input-icon" aria-hidden="true">{leadingIcon}</span>{control}</div> : control}
  </FieldLayout>;
}

type TextAreaProps = FieldProps & Omit<ComponentPropsWithoutRef<'textarea'>, 'id' | 'className'>;

export function TextAreaField({ label, className, ...textarea }: TextAreaProps) {
  const id = useId();
  return <FieldLayout label={label} className={className} id={id}><textarea {...textarea} id={id} className="form-control" /></FieldLayout>;
}

interface SelectProps<Value extends string> extends FieldProps {
  value: Value;
  options: Record<Value, string>;
  disabled?: boolean;
  onValueChange: (value: Value) => void;
}

export function SelectField<Value extends string>({ label, className, value, options, disabled, onValueChange }: SelectProps<Value>) {
  const id = useId();
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const entries = Object.entries(options) as [Value, string][];

  return <FieldLayout label={label} className={className} id={id}>
    <Select.Root value={value} disabled={disabled} onValueChange={(next) => { if (Object.hasOwn(options, next)) onValueChange(next as Value); }}>
      <Select.Trigger ref={setTrigger} id={id} aria-labelledby={`${id}-label`} className="form-control select-trigger">
        <span className="select-value"><Select.Value /></span>
        <Select.Icon className="select-arrow" aria-hidden="true"><Icon name="chevron-down" size={17} /></Select.Icon>
      </Select.Trigger>
      <Select.Portal container={trigger?.closest('dialog') ?? undefined}>
        <Select.Content className="select-menu" position="popper" align="start" sideOffset={6} collisionPadding={8}>
          <Select.ScrollUpButton className="select-scroll"><Icon name="chevron-up" size={14} /></Select.ScrollUpButton>
          <Select.Viewport className="select-viewport">
            {entries.map(([option, text]) => <Select.Item className="select-option" key={option} value={option} textValue={text}>
              <span className="select-option-label"><Select.ItemText>{text}</Select.ItemText></span>
              <Select.ItemIndicator className="select-check" aria-hidden="true"><Icon name="check" size={15} /></Select.ItemIndicator>
            </Select.Item>)}
          </Select.Viewport>
          <Select.ScrollDownButton className="select-scroll"><Icon name="chevron-down" size={14} /></Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  </FieldLayout>;
}

export function useFormFocus() {
  useEffect(() => {
    const root = document.documentElement;
    const pointer = () => { delete root.dataset.keyboardNavigation; };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Tab') root.dataset.keyboardNavigation = '';
    };
    document.addEventListener('pointerdown', pointer, true);
    document.addEventListener('keydown', keyboard, true);
    return () => {
      document.removeEventListener('pointerdown', pointer, true);
      document.removeEventListener('keydown', keyboard, true);
      pointer();
    };
  }, []);
}

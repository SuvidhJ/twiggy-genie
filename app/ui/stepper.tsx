type Props = { name: string; quantity: number; disabled?: boolean; onSet: (quantity: number) => void };

/** One less, how many, one more. */
export const Stepper = ({ name, quantity, disabled, onSet }: Props) => (
  <span className="stepper">
    <button type="button" disabled={disabled} aria-label={`One less ${name}`} onClick={() => onSet(quantity - 1)}>
      −
    </button>
    <span aria-live="polite">{quantity}</span>
    <button type="button" disabled={disabled} aria-label={`One more ${name}`} onClick={() => onSet(quantity + 1)}>
      +
    </button>
  </span>
);

type Props = {
  name: string;
  quantity: number;
  /** Where it stops going down. In a cart, one less than one takes the dish out. */
  least?: number;
  disabled?: boolean;
  onSet: (quantity: number) => void;
};

/** One less, how many, one more. */
export const Stepper = ({ name, quantity, least, disabled, onSet }: Props) => (
  <span className="stepper">
    <button
      type="button"
      disabled={disabled || quantity === least}
      aria-label={`One less ${name}`}
      onClick={() => onSet(quantity - 1)}
    >
      −
    </button>
    <span aria-live="polite">{quantity}</span>
    <button type="button" disabled={disabled} aria-label={`One more ${name}`} onClick={() => onSet(quantity + 1)}>
      +
    </button>
  </span>
);

import { Nav } from '../ui/nav.tsx';
import { Tokens } from '../profile/tokens.tsx';
import { Assistants } from './assistants.tsx';

const ASK = [
  'Order something spicy under ₹300 that arrives in 30 minutes',
  'My usual, but less spicy',
  'Where is my order?',
];

/** Ordering from somebody else's assistant. */
export default function ConnectPage() {
  return (
    <div className="with-rail">
      <Nav current="connect" />
      <main className="page">
        <header className="lead">
          <h1>Order from the assistant you already use</h1>
          <p>
            The same menu, the same cart and the same rules. No assistant can order a dish with your allergen, and none
            can order without a preview first.
          </p>
        </header>
        <Assistants />
        <section className="card">
          <h2>Then ask it</h2>
          <ul className="ask">
            {ASK.map(text => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
        <Tokens />
      </main>
    </div>
  );
}

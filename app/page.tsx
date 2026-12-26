import { BackToChat } from './ui/back-to-chat.tsx';
import { SignIn } from './ui/sign-in.tsx';
import { Thali } from './ui/thali.tsx';

const PROMISES = [
  [
    'It never guesses about allergies',
    'Every dish is checked against your allergies and diet by the server. No clever sentence, yours or a restaurant’s, can switch that off.',
  ],
  [
    'It asks before it orders',
    'You see the dishes, the total, the address and the arrival time. Nothing is placed until you say yes, and above ₹2,000 it asks twice.',
  ],
  [
    'It works where you already chat',
    'Give Claude, ChatGPT, Cursor or VS Code one address and press Allow. They get the same menu, the same cart and the same rules.',
  ],
] as const;

export default function Home() {
  return (
    <>
      <header className="hero">
        <nav>
          <strong className="brand">Twiggy Genie</strong>
          <BackToChat />
        </nav>
        <div className="hero-body">
          <div className="hero-words">
            <h1>Tell Genie what you feel like eating</h1>
            <p>
              “Something spicy under ₹300, in half an hour, no peanuts.” Genie finds it among 3,000 dishes in six cities
              and has it on its way.
            </p>
            <Thali />
          </div>
          <SignIn />
        </div>
      </header>
      <main className="promises">
        {PROMISES.map(([title, text]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{text}</p>
          </section>
        ))}
      </main>
      <footer>
        <p>
          A demo built for a hackathon. The restaurants and deliveries are made up, and nobody is charged. Map points ©
          OpenStreetMap contributors. Weather by Open-Meteo.com (CC BY 4.0).
        </p>
      </footer>
    </>
  );
}

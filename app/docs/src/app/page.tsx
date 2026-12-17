import Link from "next/link";
import { sections } from "../lib/navigation";

export default function Home() {
  return (
    <main>
      <h1>modular-cli</h1>
      <p>Uma CLI extensível para sua equipe.</p>
      <div className="cards">
        {sections.map((section) => (
          <Link className="card" href={section.href} key={section.href}>
            <h2>{section.title}</h2>
            <p>{section.description}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}

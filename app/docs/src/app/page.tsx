const sections = [
  ["Documentação", "Instalação e uso da CLI"],
  ["Desenvolvimento de Addons", "Crie e publique seus Addons"],
  ["Referência", "Comandos, SDK e componentes"],
  ["Arquitetura", "Fluxos e decisões do projeto"],
];

export default function Home() {
  return <main><h1>modular-cli</h1><p>Uma CLI extensível para sua equipe.</p><nav aria-label="Seções da documentação">{sections.map(([title, description]) => <section key={title}><h2>{title}</h2><p>{description}</p></section>)}</nav></main>;
}

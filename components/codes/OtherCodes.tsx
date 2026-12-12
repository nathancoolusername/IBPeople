import { FileCheck2, Globe2, Timer, Users } from "lucide-react";

const CARDS = [
  {
    icon: FileCheck2,
    title: "A friend's invite code",
    body: "From a friend on DiplomaHub. Use it when you sign up and you get a free IA, EE or TOK review.",
    example: "K7MPX2QH",
    foot: "8 characters · new accounts",
  },
  {
    icon: Globe2,
    title: "An ambassador's code",
    body: "From a DiplomaHub ambassador at your school. Use it when you sign up or join DiplomaPro and you get an extra IA, EE or TOK review.",
    example: "MAXI",
    foot: "Their name or a word · from ambassadors",
  },
  {
    icon: Users,
    title: "A squad code",
    body: "Join a friend's squad: a weekly board for up to 15 friends with practice points, marks won back and who's planned their week.",
    example: "Q8RT4M",
    foot: "6 characters · anyone in a squad",
  },
  {
    icon: Timer,
    title: "A Deadline room",
    body: "Jump into a friend's game of Deadline, the fast typing party game for IB students.",
    example: "WXQP",
    foot: "4 characters · while the room is open",
  },
] as const;

/** Codes: the codes that aren't shared things (invites, ambassadors, squads, Deadline). The box takes them all. */
export function OtherCodes() {
  return (
    <div className="grid sm:grid-cols-2 gap-md">
      {CARDS.map(({ icon: Icon, title, body, example, foot }) => (
        <article key={title} className="flex flex-col gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
          <div className="flex items-center justify-between gap-sm">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-fixed text-primary">
              <Icon size={18} aria-hidden="true" />
            </span>
            <span className="font-mono text-label-sm font-bold tracking-widest text-on-surface-variant" aria-label={`Looks like ${example}`}>
              {example}
            </span>
          </div>
          <h3 className="font-serif font-bold text-headline-sm text-on-surface">{title}</h3>
          <p className="text-label-md text-on-surface-variant">{body}</p>
          <p className="mt-auto text-label-sm text-on-surface-variant">{foot}</p>
        </article>
      ))}
    </div>
  );
}

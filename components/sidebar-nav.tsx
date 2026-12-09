"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconBook, IconCamera, IconFrames, IconGlobe, IconLink, IconCharacter, IconChat, IconImage, IconPalette, IconScript, IconLibrary, IconLocation, IconOverview, IconSettings, IconSparkle, IconStory, IconPulse } from "./icons";

export interface NavEntity { id: string; name: string; approved: boolean }

function Item({ href, active, icon, children, badge }: {
  href: string; active: boolean; icon: React.ReactNode; children: React.ReactNode; badge?: number;
}) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center gap-3 rounded-full border px-3.5 text-sm transition-colors ${
        active ? "border-line-strong bg-panel-2 font-medium text-text" : "border-transparent text-soft hover:border-line hover:text-text"}`}>
      <span className={active ? "text-accent" : "text-muted"}>{icon}</span>
      <span className="flex-1 truncate">{children}</span>
      {badge ? <span className="badge bg-ember font-semibold text-ink">{badge}</span> : null}
    </Link>
  );
}

function SubList({ projectId, items, path }: { projectId: string; items: NavEntity[]; path: string }) {
  if (!items.length) return null;
  return (
    <ul className="ml-11 flex flex-col border-l border-line pl-2">
      {items.map((e) => {
        const href = `/projects/${projectId}/items/${e.id}`;
        return (
          <li key={e.id}>
            <Link href={href} className={`flex min-h-10 items-center justify-between gap-2 rounded-lg px-2 text-sm ${
              path === href ? "font-medium text-text underline decoration-brand decoration-1 underline-offset-4" : "text-muted hover:text-text"}`}>
              <span className="truncate">{e.name}</span>
              {!e.approved && <span className="size-1.5 shrink-0 rounded-full bg-warn" title="Not approved yet" aria-label="Not approved yet" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function SidebarNav({ projectId, storyId, characters, locations, pendingSuggestions, showAgents, showSettings, showImport }: {
  projectId: string; storyId?: string; characters: NavEntity[]; locations: NavEntity[];
  pendingSuggestions: number; showAgents: boolean; showSettings: boolean; showImport: boolean;
}) {
  const path = usePathname();
  const base = `/projects/${projectId}`;
  return (
    <nav aria-label="Project" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="eyebrow mb-2 px-3.5">Workspace</p>
        <Item href={base} active={path === base || path === `${base}/add`} icon={<IconOverview />}>Overview</Item>
        {storyId && (
          <Item href={`${base}/items/${storyId}`} active={path === `${base}/items/${storyId}`} icon={<IconStory />}>
            Story
          </Item>
        )}
        <Item href={`${base}/world`} active={path === `${base}/world`} icon={<IconGlobe />}>World &amp; Time</Item>
        <Item href={`${base}/knowledge`} active={path === `${base}/knowledge`} icon={<IconLibrary />}>Knowledge Base</Item>
        <Item href={`${base}/posts`} active={path === `${base}/posts`} icon={<IconChat />}>Posts</Item>
        <Item href={`${base}/ticker`} active={path === `${base}/ticker`} icon={<IconPulse />}>Ticker</Item>
        <Item href={`${base}/ticker/grid`} active={path === `${base}/ticker/grid`} icon={<IconFrames />}>Grid workshop</Item>
        <Item href={`${base}/connections`} active={path === `${base}/connections`} icon={<IconLink />}>Connections</Item>
        <Item href={`${base}/treatment`} active={path === `${base}/treatment`} icon={<IconBook />}>Treatment</Item>
        <Item href={`${base}/script`} active={path === `${base}/script`} icon={<IconScript />}>Script desk</Item>
        <Item href={`${base}/storyboards`} active={path.startsWith(`${base}/storyboards`)} icon={<IconFrames />}>Storyboards</Item>
        {showImport && (
          <Item href={`${base}/references`} active={path === `${base}/references` || path === `${base}/import`} icon={<IconImage />}>References</Item>
        )}
        {showAgents && (
          <Item href={`${base}/suggestions`} active={path === `${base}/suggestions`} icon={<IconSparkle />} badge={pendingSuggestions}>
            Suggestions
          </Item>
        )}
      </div>
      {showAgents && (
        <div className="flex flex-col gap-1">
          <p className="eyebrow mb-2 px-3.5">Your partners</p>
          <Item href={`${base}/partners/story`} active={path === `${base}/partners/story`} icon={<IconChat />}>Storybuilder</Item>
          <Item href={`${base}/partners/world`} active={path === `${base}/partners/world`} icon={<IconGlobe />}>World Builder</Item>
          <Item href={`${base}/partners/dialogue`} active={path === `${base}/partners/dialogue`} icon={<IconScript />}>Dialogue partner</Item>
          <Item href={`${base}/partners/shots`} active={path === `${base}/partners/shots`} icon={<IconCamera />}>Shot Builder</Item>
          <Item href={`${base}/partners/design`} active={path === `${base}/partners/design`} icon={<IconPalette />}>Design partner</Item>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <p className="eyebrow mb-2 px-3.5">Develop</p>
        <Item href={`${base}#characters`} active={false} icon={<IconCharacter />}>Characters</Item>
        <SubList projectId={projectId} items={characters} path={path} />
        <Item href={`${base}#locations`} active={false} icon={<IconLocation />}>Locations</Item>
        <SubList projectId={projectId} items={locations} path={path} />
      </div>
      {showSettings && (
        <div className="flex flex-col gap-1">
          <Item href={`${base}/settings`} active={path === `${base}/settings`} icon={<IconSettings />}>Project settings</Item>
        </div>
      )}
    </nav>
  );
}

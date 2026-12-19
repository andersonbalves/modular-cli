"use client";
import {
  SearchDialog as Dialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogFooter,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  TagsList,
  TagsListItem,
  type SharedProps,
} from "fumadocs-ui/components/dialog/search";
import { useStaticSearch } from "fumadocs-core/search/client";
import { useRouter } from "next/navigation";
import { useState } from "react";

const basePath = process.env.DOCS_BASE_PATH ?? "";

/** Search over the index exported at build time; no request leaves the site. */
export function SearchDialog(props: SharedProps) {
  const [tag, setTag] = useState<string | undefined>();
  const search = useStaticSearch({ from: `${basePath}/api/search`, tag });
  const router = useRouter();
  return (
    <Dialog
      {...search}
      {...props}
      onSelect={(item) => {
        if (item.type === "action") return item.onSelect();
        props.onOpenChange(false);
        router.push(item.url);
      }}
    >
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
        <SearchDialogFooter>
          <TagsList tag={tag} onTagChange={setTag} allowClear aria-label="Filtrar busca por perfil">
            <TagsListItem value="cli">Usar a CLI</TagsListItem>
            <TagsListItem value="addons">Desenvolver Addons</TagsListItem>
            <TagsListItem value="core">Desenvolver a CLI</TagsListItem>
          </TagsList>
        </SearchDialogFooter>
      </SearchDialogContent>
    </Dialog>
  );
}

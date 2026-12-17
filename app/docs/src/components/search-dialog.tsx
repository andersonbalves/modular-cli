"use client";
import {
  SearchDialog as Dialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  type SharedProps,
} from "fumadocs-ui/components/dialog/search";
import { useStaticSearch } from "fumadocs-core/search/client";
import { useRouter } from "next/navigation";

const basePath = process.env.DOCS_BASE_PATH ?? "";

/** Search over the index exported at build time; no request leaves the site. */
export function SearchDialog(props: SharedProps) {
  const search = useStaticSearch({ from: `${basePath}/api/search` });
  const router = useRouter();
  return (
    <Dialog
      {...search}
      {...props}
      onSelect={(item) => {
        if (item.type === "action") return item.onSelect();
        props.onOpenChange(false);
        // TypeDoc pages are plain HTML files, not routes of the application.
        if (item.url.startsWith("/generated/")) window.location.assign(`${basePath}${item.url}`);
        else router.push(item.url);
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
      </SearchDialogContent>
    </Dialog>
  );
}

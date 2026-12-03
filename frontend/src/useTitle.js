import { useEffect } from "react";

const SITE = "EstateHub";

/** Set the browser tab title and meta description for the current page (helps SEO and sharing). */
export default function useTitle(title, description) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE}` : `${SITE}: homes for sale and rent in Nigeria`;
    if (description) {
      let tag = document.querySelector('meta[name="description"]');
      if (!tag) {
        tag = document.createElement("meta");
        tag.name = "description";
        document.head.appendChild(tag);
      }
      tag.content = description.slice(0, 160);
    }
  }, [title, description]);
}

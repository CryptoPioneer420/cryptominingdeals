import { useEffect } from 'react';

const SITE_NAME = 'Cryptominingdeals';

export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title
      ? `${title} | ${SITE_NAME}`
      : `${SITE_NAME} - ASIC Mining Intelligence Platform`;
  }, [title]);
}

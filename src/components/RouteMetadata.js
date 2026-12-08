import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useIntl } from 'react-intl';
import { getPageMetadata, updatePageMetadata } from '../utilities/seo';

export default function RouteMetadata() {
  const { pathname, search } = useLocation();
  const intl = useIntl();

  useEffect(() => {
    const metadata = getPageMetadata(pathname, search, intl.locale, intl);
    if (metadata) updatePageMetadata(metadata);
  }, [intl, pathname, search]);

  return null;
}

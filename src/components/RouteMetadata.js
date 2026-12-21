import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useIntl } from 'react-intl';
import { getPageMetadata, updatePageMetadata } from '../utilities/seo';

export default function RouteMetadata() {
  const { pathname, search } = useLocation();
  const { locale } = useIntl();

  useEffect(() => {
    const metadata = getPageMetadata(pathname, search, locale);
    if (metadata) updatePageMetadata(metadata);
  }, [locale, pathname, search]);

  return null;
}

import React, { useEffect, useState } from "react";

import ArrowLeft from "../../../assets/icons/ArrowLeft";
import { connect } from "react-redux";
import navigationCollectionItems from "../../../utilities/navigationCollectionItems";
import { slugSanitize, replaceSlugInPath } from "../../../utilities/browser";
import { featuredImageProps } from "../../../utilities/featuredImageProps";
import { useArrowKeyNavigation } from "../../../utilities/useArrowKeyNavigation";
import { useParams, useLocation, Link } from "react-router-dom";

function CollectionItemsArrowNavigationBottomFixed({
  collection,
  currentItem,
  keyboardDisabled = false,
}) {
  const { type: collectionName } = useParams();
  const location = useLocation();
  const [navItems, setNavItems] = useState({
    currentIndex: {},
    prevIndex: {},
    nextItem: {},
  });

  // Update navigation items when collection data arrives from Redux
  useEffect(() => {
    if (collection && collection.length > 0) {
      const { currentIndex, prevIndex, nextItem } = navigationCollectionItems(
        collection,
        slugSanitize(location.pathname)
      );
      setNavItems({ currentIndex, prevIndex, nextItem });
    }
  }, [collection, location.pathname]);

  const generateHref = (item) =>
    replaceSlugInPath(location.pathname, item.slug);

  const hasNavItems = Boolean(
    navItems.prevIndex &&
    navItems.nextItem &&
    Object.keys(navItems.prevIndex).length !== 0 &&
    Object.keys(navItems.nextItem).length !== 0
  );

  useArrowKeyNavigation({
    prevHref: hasNavItems ? generateHref(navItems.prevIndex) : null,
    nextHref: hasNavItems ? generateHref(navItems.nextItem) : null,
    state: { scrollToImage: true, keepPreviousItem: true, previousItem: currentItem },
    disabled: keyboardDisabled,
  });

  function ItemPreview({ className, item, side, type = "desktop" }) {
    const noImage = "/images/no-image.png";
    const media = item?._embedded?.["wp:featuredmedia"]?.[0];

    const title = item?.title?.rendered;
    const collectionLength = collection?.length || 0;
    const itemIndex = collection
      ? collection.map((item) => item?.title?.rendered).indexOf(title)
      : -1;

    // if (showPreview) {
    return (
      <Link
        className="collection-items-arrow-navigation_link-block"
        to={generateHref(item)}
        state={{
          scrollToImage: true,
          keepPreviousItem: true,
          previousItem: currentItem,
        }}
      >
        <div
          className={`item-preview item-preview__show show ${side}`}
        >
          <div className="item-preview_inner">
            <div className={`left-arrow show `}>
              <ArrowLeft
                width="21px"
                color="#fff"
              />
            </div>
            <div className="item-preview_inner_content">
              <div className="item-preview__image">
                <img
                  className="img-fluid"
                  {...(media ? featuredImageProps(media, "110px") : { src: noImage })}
                  alt={item.title.rendered}
                />
              </div>
              <h5 className="h5">{title}</h5>
              <p className="item-preview__counter">
                {itemIndex + 1}/{collectionLength}
              </p>
            </div>
          </div>
        </div>
      </Link>
    );
  }

  if (hasNavItems) {
    return (
      <div className="collection-items-arrow-navigation_bottom">
        <ItemPreview
          side={"prevIndex"}
          item={navItems.prevIndex}
          className={"show"}
          type="mobile"
          // className={showPreview ? "show" : ""}
        />
        <ItemPreview
          side={"nextItem"}
          item={navItems.nextItem}
          className={"show"}
          type="mobile"
          // className={showPreview ? "show" : ""}
        />
      </div>
    );
  } else {
    return null;
  }
}

const mapStateToProps = (state) => {
  return {
    collection: state.collections.byType,
  };
};

export default connect(mapStateToProps)(CollectionItemsArrowNavigationBottomFixed);

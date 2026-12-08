import { fetchCollections, fetchItemFromCollection } from "../../../actions";
import { useEffect, useRef, useState } from "react";
import { useParams, useLocation, useNavigationType } from "react-router-dom";

import Col from "react-bootstrap/Col";
import CollectionItemsArrowNavigation from "./CollectionItemsArrowNavigation";
import CollectionItemsArrowNavigationBottomFixed from "./CollectionItemsArrowNavigationBottomFixed";
import Container from "react-bootstrap/Container";
import { Link } from "react-router-dom";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import React from "react";
import Row from "react-bootstrap/Row";
import SocialsShare from "../../socials/socialsShare";
import Spinner from "react-bootstrap/Spinner";
import { connect } from "react-redux";
import { withIntl } from "../../../utilities/withIntl";
import { useMatchMedia } from "../../../utilities/useMatchMedia";
import { featuredImageProps } from "../../../utilities/featuredImageProps";
import { updatePageMetadata } from "../../../utilities/seo";

function matchesRouteSlug(itemSlug, routeSlug) {
  if (typeof itemSlug !== "string") return false;
  try {
    return decodeURIComponent(itemSlug) === routeSlug;
  } catch {
    return itemSlug === routeSlug;
  }
}

function CollectionsDetailItem({
  fetchItemFromCollection,
  fetchCollections,
  itemFomCollection,
  collection,
  collectionCategoryId,
  intl,
}) {
  const { item: itemName, type: collectionName } = useParams();
  const location = useLocation();
  const navigationType = useNavigationType();
  const noImage = "/images/no-image.png";
  const [loaded, setLoaded] = useState(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const backUrl =
    location.pathname.replace("detail", "intro").split("/").slice(0, -1).join("/");
  const isDesktopResolution = useMatchMedia("(min-width:992px)", true);
  const isFetchingCollection = useRef(false);
  const mobileImageRef = useRef(null);
  const pendingImageScroll = useRef(false);

  useEffect(() => {
    pendingImageScroll.current = Boolean(location.state?.scrollToImage);
  }, [location.key, location.state]);

  useEffect(() => {
    let isCurrentRequest = true;
    fetchItemFromCollection(itemName)
      .then((payload) => payload || {}, () => ({}))
      .then((item) => {
        if (isCurrentRequest) setLoaded({ itemName, item });
      });
    return () => {
      isCurrentRequest = false;
    };
  }, [fetchItemFromCollection, itemName]);

  // Redux holds the item of whichever request finished last, which can be a slower
  // request for another item, so it is only shown until this URL's request settles.
  // Arrow navigation keeps it on screen until the next one arrives; any other
  // navigation must not show it under the new URL.
  const keepsPreviousItem =
    navigationType === "PUSH" && Boolean(location.state?.keepPreviousItem);
  const previousRouteItem =
    keepsPreviousItem && location.state?.previousItem
      ? location.state.previousItem
      : null;
  const storedItem =
    previousRouteItem ||
    (matchesRouteSlug(itemFomCollection?.slug, itemName) ? itemFomCollection : {});
  const item = loaded?.itemName === itemName ? loaded.item : storedItem;

  useEffect(() => {
    if (!item.title?.rendered) return;
    const text = (value) => {
      const element = document.createElement("div");
      element.innerHTML = value || "";
      return (element.textContent || "").replace(/\s+/g, " ").trim();
    };
    const title = text(item.title.rendered);
    const description = text(item.excerpt?.rendered || item.content?.rendered);
    updatePageMetadata({
      title: `${title} | ${intl.formatMessage({ id: "headline" })}`,
      description: Array.from(description || title).slice(0, 157).join(""),
      canonical: location.pathname,
      image: item._embedded?.["wp:featuredmedia"]?.[0]?.source_url,
      type: "article",
    });
  }, [intl, item, location.pathname]);

  // Runs after the newly fetched item has rendered, so the image position is final
  useEffect(() => {
    if (
      !pendingImageScroll.current ||
      !matchesRouteSlug(item?.slug, itemName) ||
      !mobileImageRef.current
    ) return;
    pendingImageScroll.current = false;
    mobileImageRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [item, itemName]);

  // Fetch collection data for arrow navigation components
  useEffect(() => {
    // Prevent duplicate fetches
    if (isFetchingCollection.current) {
      return;
    }

    // Find category ID and fetch (categories from sessionStorage - they rarely change)
    const categoriesFromStorage = sessionStorage.getItem("categories");
    if (categoriesFromStorage) {
      try {
        const categories = JSON.parse(categoriesFromStorage);
        const category = categories.find((c) => c.slug === collectionName);
        if (category) {
          if (collectionCategoryId === category.id) return;
          isFetchingCollection.current = true;
          fetchCollections(category.id)
            .then(() => {
              isFetchingCollection.current = false;
            })
            .catch(() => {
              isFetchingCollection.current = false;
            });
        }
      } catch (e) {
        console.error("Error parsing categories:", e);
      }
    }
  }, [collectionName, fetchCollections, collection, collectionCategoryId]);

  function renderContent() {
    const media = item._embedded["wp:featuredmedia"]?.[0];
    const imageProps = media
      ? featuredImageProps(media, "(min-width: 1200px) 590px, (min-width: 992px) 500px, (min-width: 768px) 660px, (min-width: 576px) 440px, calc(100vw - 84px)")
      : { src: noImage };

    return (
      <div
        className={`collections-item ${
          !isDesktopResolution && "pb-0"
        } collections-page__wrap`}
      >
        {/* BACK NAVIGATION AND SOCIAL SHARES */}
        <Container>
          <div className="hero-inner__wrap__sm collections-item-header-nav">
            <div className="back-link">
              <Link
                className="link cta_outline cta_outline__dark"
                to={`${backUrl}#gallery`}
                itemProp="url"
                target=""
                dangerouslySetInnerHTML={{
                  __html:
                    "<spam class='me-3'>" +
                    '<svg width="65" height="8" viewBox="0 0 65 8" fill="none" xmlns="http://www.w3.org/2000/svg">\n' +
                    '<path d="M0.646446 3.64645C0.451187 3.84171 0.451187 4.15829 0.646446 4.35355L3.82843 7.53553C4.02369 7.7308 4.34027 7.7308 4.53553 7.53553C4.7308 7.34027 4.7308 7.02369 4.53553 6.82843L1.70711 4L4.53553 1.17157C4.7308 0.976311 4.7308 0.659728 4.53553 0.464466C4.34027 0.269204 4.02369 0.269204 3.82843 0.464466L0.646446 3.64645ZM65 3.5L1 3.5V4.5L65 4.5V3.5Z" />\n' +
                    "</svg>" +
                    "</spam>" +
                    intl.formatMessage({ id: "back" }),
                }}
              ></Link>
            </div>
            <SocialsShare
              articleTitle={item.title.rendered}
              page="share-page"
            />
          </div>
        </Container>
        {/* ITEM SPECIFIC AND ARROWS */}
        <main>
          <section className="position-relative">
            {isDesktopResolution && (
              <CollectionItemsArrowNavigation currentItem={item} keyboardDisabled={lightboxOpen} />
            )}

            <Container>
              <Row>
                <Col lg={5}>
                  <div className="collections-item__title-wrap">
                    <h2 className="h2">{item.title.rendered}</h2>
                    {!isDesktopResolution && (
                      <div
                        ref={mobileImageRef}
                        className="collections-item__img__wrap"
                        style={{ cursor: "zoom-in" }}
                        onClick={() => setLightboxOpen(true)}
                      >
                        <img
                          className="img-fluid"
                          style={{ pointerEvents: "none" }}
                          loading="eager"
                          fetchPriority="high"
                          decoding="async"
                          {...imageProps}
                          alt={item.title.rendered}
                        />
                      </div>
                    )}
                  </div>
                  <div className="collections-item__tech-list__wrap">
                    <ul className="collections-item__tech-list">
                      <li className="collections-item__tech-list__item">
                        <p
                          className="collections-item__tech-list__item__label"
                          dangerouslySetInnerHTML={{
                            __html: intl.formatMessage({
                              id: "collection.item.material",
                            }),
                          }}
                        />
                        <p className="collections-item__tech-list__item__text">
                          {item.collection_item_material}
                        </p>
                      </li>
                      <li className="collections-item__tech-list__item">
                        <p
                          className="collections-item__tech-list__item__label"
                          dangerouslySetInnerHTML={{
                            __html: intl.formatMessage({
                              id: "collection.item.sizes",
                            }),
                          }}
                        />
                        <p className="collections-item__tech-list__item__text">
                          {item.collection_item_size}
                        </p>
                      </li>
                      <li className="collections-item__tech-list__item">
                        <p
                          className="collections-item__tech-list__item__label"
                          dangerouslySetInnerHTML={{
                            __html: intl.formatMessage({
                              id: "collection.item.dating",
                            }),
                          }}
                        />
                        <p className="collections-item__tech-list__item__text">
                          {item.collection_item_dating}
                        </p>
                      </li>
                      <li className="collections-item__tech-list__item">
                        <p
                          className="collections-item__tech-list__item__label"
                          dangerouslySetInnerHTML={{
                            __html: intl.formatMessage({
                              id: "collection.item.location",
                            }),
                          }}
                        />
                        <p className="collections-item__tech-list__item__text">
                          {item.collection_item_location}
                        </p>
                      </li>
                      <li className="collections-item__tech-list__item">
                        <p
                          className="collections-item__tech-list__item__label"
                          dangerouslySetInnerHTML={{
                            __html: intl.formatMessage({
                              id: "collection.item.inventory-number",
                            }),
                          }}
                        />
                        <p className="collections-item__tech-list__item__text">
                          {item.collection_item_inventory_number}
                        </p>
                      </li>
                    </ul>
                  </div>
                </Col>
                {isDesktopResolution && (
                  <Col lg={7}>
                    <div
                      className="collections-item__img__wrap"
                      style={{ cursor: "zoom-in" }}
                      onClick={() => setLightboxOpen(true)}
                    >
                      <img
                        className="img-fluid"
                        style={{ pointerEvents: "none" }}
                        loading="eager"
                        fetchPriority="high"
                        decoding="async"
                        {...imageProps}
                        alt={item.title.rendered}
                      />
                    </div>
                  </Col>
                )}
              </Row>
            </Container>
          </section>
          <hr className="mt-60" />
          <section className={!isDesktopResolution ? "collections-item" : ""}>
            <Container>
              <Row>
                <Col md={6}>
                  <div className="collections-item__description">
                    <h4 className="collections-item__description__title">
                      Описание
                    </h4>
                    <p
                      className="collections-item__description__text paragraph-2"
                      dangerouslySetInnerHTML={{
                        __html: item.content.rendered,
                      }}
                    />
                    {/*<p
                      className="collections-item__description__author paragraph-2"
                      dangerouslySetInnerHTML={{
                        __html: item._embedded.author[0].name,
                      }}
                    />*/}
                  </div>
                </Col>
              </Row>
            </Container>
          </section>
          {!isDesktopResolution && (
            <section>
              <CollectionItemsArrowNavigationBottomFixed currentItem={item} keyboardDisabled={lightboxOpen} />
            </section>
          )}
        </main>

        <Lightbox
          open={lightboxOpen}
          close={() => setLightboxOpen(false)}
          slides={[{
            src: media ? media.source_url : noImage,
          }]}
          plugins={[Zoom]}
          carousel={{ finite: true }}
          zoom={{ maxZoomPixelRatio: 4, scrollToZoom: true }}
          render={{ buttonPrev: () => null, buttonNext: () => null }}
        />
      </div>
    );
  }

  function renderLoading() {
    return (
      <div className="spinner-wrap">
        <Spinner className="spinner" animation="border" role="status" />
      </div>
    );
  }

  return Object.keys(item).length ? renderContent() : renderLoading();
}
const mapStateToProps = (state) => {
  return {
    itemFomCollection: state.itemFomCollection.data,
    collection: state.collections.byType,
    collectionCategoryId: state.collections.byTypeCategoryId,
  };
};

const mapDispatchToProps = (dispatch) => ({
  // unwrap() so the caller gets the raw payload and failures reject
  fetchItemFromCollection: (item) =>
    dispatch(fetchItemFromCollection(item)).unwrap(),
  fetchCollections: (parent) => dispatch(fetchCollections(parent)),
});

export default withIntl(
  connect(mapStateToProps, mapDispatchToProps)(CollectionsDetailItem)
);

import React, { Component } from "react";
import { selectCategories } from "../../../store/selectors";
import { fetchNews, resetFetchNews } from "../../../actions";

import Col from "react-bootstrap/Col";
import Container from "react-bootstrap/Container";
import HeroInner from "../../hero/HeroInner";
import Nav from "react-bootstrap/Nav";
import PostSummaryList from "../../newsAndEventsList/PostSummaryList";
import Row from "react-bootstrap/Row";
import Spinner from "react-bootstrap/Spinner";
import aboutUsImage from "../../../assets/images/about_us_section_bg.png";
import { connect } from "react-redux";
import { extractIdAndCategories } from "../../../utilities/browser";
import heroImage from "../../../assets/images/baseHero.jpg";
import { isEqual } from "lodash";
import { withRouter } from "../../../utilities/withRouter";
import { withIntl } from "../../../utilities/withIntl";
import { Link } from "react-router-dom";

class NewsPage extends Component {
  newsRequest = null;

  navLinks = [
    {
      href: "/news-and-events",
      className: "tab_list-link",
      eventKey: "link-1",
      label: "Всички",
    },
    {
      href: "/news",
      className: "tab_list-link",
      eventKey: "link-2",
      label: "Новини",
    },
    {
      href: "/events",
      className: "tab_list-link",
      eventKey: "link-3",
      label: "Събития",
    },
  ];

  state = {
    bgHero: null,
    bgAboutUs: null,
    listOfNewsAndEvents: [],
    news: [],
    currentNews: [],
    categories: [],
    prevY: 0,
    page: 1,
    lastPage: null,
    newsError: false,
    isLoading: true,
  };

  fetchData = (slug, page, per_page, listFrom, props, propsCategories) => {
    const { slugId, categories } = extractIdAndCategories(
      slug,
      listFrom,
      props,
      propsCategories
    );
    this.setState({ categories });
    if (slugId == null) {
      this.newsRequest = null;
      if (categories.length > 0) {
        console.error(`Category not found: ${slug}`);
        this.setState({ isLoading: false, newsError: true });
      }
      return false;
    }

    this.setState({
      isLoading: true,
      ...(page === 1 ? { newsError: false } : {}),
    });
    const request = this.props.fetchNews(slugId, page, per_page);
    this.newsRequest = request;
    request
      .then((action) => {
        if (this.newsRequest !== request) return;
        if (fetchNews.fulfilled.match(action)) {
          this.setState((state) => ({
            page,
            lastPage: action.meta.totalPages,
            currentNews: action.payload,
            news: page === 1 ? action.payload : [...state.news, ...action.payload],
            newsError: false,
          }));
        } else {
          this.setState((state) => ({
            page: page === 1 ? 0 : Math.min(state.page, page - 1),
            newsError: true,
          }));
        }
        this.newsRequest = null;
        this.setState({ isLoading: false });
      })
      .catch((error) => {
        if (this.newsRequest !== request) return;
        this.newsRequest = null;
        this.setState((state) => ({
          isLoading: false,
          page: page === 1 ? 0 : Math.min(state.page, page - 1),
          newsError: true,
        }));
        console.error("Failed to load news", error);
      });
    return true;
  };

  //FETCH DATA WHEN SCROLL TO THE BOTTOM
  handleObserver(entities, observer) {
    const { location } = this.props;
    const y = entities[0].boundingClientRect.y;
    const categories = this.props.categories.length > 0
      ? this.props.categories
      : this.state.categories;
    if (
      this.state.prevY > y &&
      !this.state.isLoading &&
      !this.newsRequest &&
      (this.state.lastPage == null || this.state.page < this.state.lastPage)
    ) {
      const curPage = this.state.page + 1;
      this.fetchData(
        location.pathname,
        curPage,
        10,
        "props",
        this.props,
        categories
      );
    }
    this.setState({ prevY: y });
  }

  componentDidMount() {
    this.props.resetFetchNews();
    this.setState({
      bgHero: heroImage,
      bgAboutUs: aboutUsImage,
    });
    // this.setState({listOfNewsAndEvents: this.props.news})

    const { location } = this.props;
    const requestedPage = this.getRequestedPage(location.search);
    // react can't update when there are changes in storage,
    // however, the storage contains "categories" from the first load,
    // so we have to check the storage when component is mounting
    if (this.props.categories.length > 0) {
      this.fetchData(location.pathname, requestedPage, 10, "props", this.props, this.props.categories);
    } else if (
      sessionStorage.getItem("categories") &&
      !isEqual(
        JSON.parse(sessionStorage.getItem("categories")),
        this.state.categories
      )
    ) {
      this.fetchData(
        location.pathname,
        requestedPage,
        10,
        "storage",
        this.props,
        this.state.categories
      );
    }
    // OPTIONS FOR INFINITE SCROLL
    var options = {
      root: null,
      rootMargin: "0px",
      threshold: 0.9,
    };

    this.observer = new IntersectionObserver(
      this.handleObserver.bind(this),
      options
    );
    this.observer.observe(this.loadingRef);
  }

  componentDidUpdate(prevProps) {
    const pathChanged = prevProps.location.pathname !== this.props.location.pathname;
    const pageChanged =
      this.getRequestedPage(prevProps.location.search) !==
      this.getRequestedPage(this.props.location.search);
    const navigatedToDifferentPage =
      prevProps.location.key !== this.props.location.key &&
      this.getRequestedPage(this.props.location.search) !== this.state.page;
    if (pathChanged || pageChanged || navigatedToDifferentPage) {
      this.newsRequest = null;
      const requestedPage = pathChanged ? 1 : this.getRequestedPage(this.props.location.search);
      this.setState({ page: 1, lastPage: null, news: [], newsError: false, isLoading: false }, () => {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        const categories = this.props.categories.length > 0
          ? this.props.categories
          : this.state.categories;
        this.fetchData(this.props.location.pathname, requestedPage, 10, "props", this.props, categories);
      });
      return;
    }
    if (
      prevProps.categories !== this.props.categories &&
      this.props.categories.length > 0 &&
      !isEqual(this.props.categories, this.state.categories)
    ) {
      const { location } = this.props;
      const { pathname } = location;
      const currentCategoryId = extractIdAndCategories(
        pathname,
        "props",
        this.props,
        this.state.categories
      )?.slugId;
      const nextCategoryId = extractIdAndCategories(
        pathname,
        "props",
        this.props,
        this.props.categories
      )?.slugId;

      if (nextCategoryId != null && currentCategoryId === nextCategoryId) {
        this.setState({ categories: this.props.categories });
      } else {
        this.newsRequest = null;
        const requestedPage = this.getRequestedPage(location.search);
        this.setState({ page: requestedPage, lastPage: null, news: [], newsError: false, isLoading: false }, () => {
          this.fetchData(
            pathname,
            requestedPage,
            10,
            "props",
            this.props,
            this.props.categories
          );
        });
      }
    }

  }

  getRequestedPage(search) {
    const page = Number(new URLSearchParams(search).get("page"));
    return Number.isInteger(page) && page > 1 ? page : 1;
  }

  getPageCount() {
    const categorySlug = this.props.location.pathname.replace(/^\/|\/$/g, "");
    const category = this.state.categories.find((item) => item.slug === categorySlug);
    return Math.ceil((Number(category?.count) || 0) / 10);
  }

  // First, last, the URL-selected page and the pages around the loaded one; null marks a gap.
  getPageLinks(currentPage) {
    const pageCount = this.getPageCount();
    const links = [];
    for (let page = 1; page <= pageCount; page++) {
      if (
        page !== 1 &&
        page !== pageCount &&
        page !== currentPage &&
        Math.abs(page - this.state.page) > 2
      ) continue;
      if (links.length > 0 && page - links[links.length - 1] > 1) links.push(null);
      links.push(page);
    }
    return links;
  }

  componentWillUnmount() {
    this.newsRequest = null;
    this.observer.disconnect();
  }

  render() {
    const { location, intl } = this.props;
    const currentPage = this.getRequestedPage(location.search);
    // Highlight only a page opened via ?page=, and only until infinite scroll appends more.
    const highlightedPage = new URLSearchParams(location.search).has("page") && this.state.page === currentPage
      ? currentPage
      : null;
    return (
      <div className="home-page__wrap">
        <HeroInner title={"news-and-events"} subtitle={""} />

        <div className="tab_list-container tab_list-container_content-dark">
          <Container className="tab_list-container__layout">
            <Row>
              <Col lg={2}>
                <Nav
                  defaultActiveKey="/news-and-events"
                  className="nae__filter__wrap flex-row justify-content-around justify-content-lg-start flex-lg-column"
                >
                  {this.navLinks.map((link) => (
                      <Nav.Link
                        as={Link}
                        to={link.href}
                        active={location.pathname === link.href}
                        key={link.label}
                        eventKey={link.eventKey}
                        className={link.className}
                      >
                        {link.label}
                      </Nav.Link>
                    ))}
                </Nav>
              </Col>
              <Col lg={9}>
                <div style={{ minHeight: "1000px" }}>
                  <PostSummaryList
                    listOfNewsAndEvents={this.state.news}
                    imageSizes="(min-width: 1200px) 322px, (min-width: 992px) 266px, (min-width: 768px) 672px, (min-width: 576px) 452px, calc(100vw - 48px)"
                  />
                  {this.state.isLoading && !this.state.newsError && (
                    <div className="spinner-wrap">
                      <Spinner
                        className="spinner"
                        animation="border"
                        role="status"
                      />
                    </div>
                  )}
                  {!this.state.isLoading && this.getPageCount() > 1 && (
                    <nav
                      aria-label={intl.formatMessage({ id: "news-pagination" })}
                      className="news-pagination d-flex flex-wrap align-items-center gap-2 mt-4"
                    >
                      {this.getPageLinks(currentPage).map((page, index) => {
                        if (page === null) {
                          return <span key={`gap-${index}`} aria-hidden="true">…</span>;
                        }
                        const to = page === 1
                          ? location.pathname
                          : `${location.pathname}?page=${page}`;
                        return (
                          <Link
                            key={page}
                            to={to}
                            aria-current={currentPage === page ? "page" : undefined}
                            aria-label={intl.formatMessage({ id: "news-pagination-page" }, { page })}
                            className={`news-pagination__link btn btn-outline-secondary${highlightedPage === page ? " active fw-bold" : ""}`}
                          >
                            {page}
                          </Link>
                        );
                      })}
                    </nav>
                  )}
                </div>
                <div ref={(loadingRef) => (this.loadingRef = loadingRef)} />
              </Col>
            </Row>
          </Container>
        </div>
      </div>
    );
  }
}

const mapStateToProps = (state) => {
  return {
    categories: selectCategories(state),
  };
};

export default withRouter(withIntl(connect(mapStateToProps, {
  fetchNews,
  resetFetchNews,
})(NewsPage)));

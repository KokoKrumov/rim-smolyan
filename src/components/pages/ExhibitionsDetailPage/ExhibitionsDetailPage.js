import React, { Component } from "react";
import { selectExhibitionArticle } from "../../../store/selectors";
import { connect } from "react-redux";
import { fetchExhibitions, fetchExhibitionArticle } from "../../../actions";
import Article from "../../Article/Article";
import { withIntl } from "../../../utilities/withIntl";
import { withRouter } from "../../../utilities/withRouter";
import NotFound from "../NotFound";
import Spinner from "react-bootstrap/Spinner";
import { updateArticleMetadata } from "../../../utilities/seo";
class ExhibitionsDetailPage extends Component {
  state = {
    articleId: null,
    article: null,
    articleType: null,
    isPageExist: null,
    isLoading: true,
    articleSection: "exhibitions",
  };

  fetchData = () => {
    this.props
      .fetchExhibitionArticle(this.props.match.params.articleSlug)
      .then(() => {
        if (this.props?.exhibitionArticle) {
          this.setState({
            article: this.props?.exhibitionArticle[0],
            articleSection: "exhibitions",
            isLoading: false,
          });
        }
      });
  };

  componentDidMount() {
    this.fetchData();
  }

  componentDidUpdate(_prevProps, prevState) {
    if (this.state.article && this.state.article !== prevState.article) {
      updateArticleMetadata(
        this.state.article,
        this.props.location.pathname,
        this.props.intl.locale,
      );
    }
  }

  setBreadcrumbs = () => {
    const { intl } = this.props;

    return `${intl.formatMessage({ id: "temporary-exhibitions-title" })} - ${
      this.state.article ? this.state.article.title.rendered : null
    }`;
  };

  provideContentByType = () => {
    if (this.state.isPageExist === null) {
      const data = {
        breadcrumbs: this.setBreadcrumbs(),
        detailContainer: "exhibition-container",
        article: this.state.article,
        articleSection: this.state.articleSection,
      };
      return <Article data={data} />;
    } else if (this.state.isPageExist === false) {
      return <NotFound />;
    }
  };

  render() {
    if (!this.state.isLoading && this.props.exhibitions) {
      return this.provideContentByType();
    } else {
      return (
        <div className="spinner-wrap">
          <Spinner className="spinner" animation="border" role="status" />
        </div>
      );
    }
  }
}

const mapStateToProps = (state) => {
  return {
    exhibitionArticle: selectExhibitionArticle(state),
    exhibitions: state.exhibitions,
  };
};

export default withRouter(withIntl(
  connect(mapStateToProps, { fetchExhibitionArticle, fetchExhibitions })(
    ExhibitionsDetailPage
  )
));

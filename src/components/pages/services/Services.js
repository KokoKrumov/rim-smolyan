import React, { Component } from "react";
import { selectRoutes, selectServices } from "../../../store/selectors";
import { connect } from "react-redux";
import { withIntl } from "../../../utilities/withIntl";
import HeroInner from "../../hero/HeroInner";
import Container from "react-bootstrap/Container";
import InfoColumn from "../../infoColumn/InfoColumn";
import Col from "react-bootstrap/Col";
import Row from "react-bootstrap/Row";
import imgTraveling from "../../../assets/images/traveling.png";
import { fetchRoutes, fetchServices } from "../../../actions";
import CardInfoLine from "../../infoLine/CardInfoLine";
import Spinner from "react-bootstrap/Spinner";

class Services extends Component {
  state = {
    routesLoaded: false,
    servicesLoaded: false,
  };

  componentDidMount() {
    this.props.fetchRoutes().then(() => {
      this.setState({ routesLoaded: true });
    });
    this.props.fetchServices().then(() => {
      this.setState({ servicesLoaded: true });
    });
  }

  render() {
    const { intl, routes, services } = this.props;
    return (
      <div className="services-page">
        <HeroInner title={"services"} />
        <main className="services-page__main">
          <section>
            <Container className="position-relative">
              <Row>
                <InfoColumn
                  title={"workshops"}
                  text={"workshops-text"}
                  isSmall={true}
                  columns={2}
                />
              </Row>
            </Container>
          </section>
          <section className="section section-routes">
            <Container>
              <Row className="justify-content-between">
                <Col lg={5}>
                  <Row>
                    <InfoColumn
                      title={"routes"}
                      text={"routes-text"}
                      columns={1}
                      isSmall={true}
                    />
                  </Row>
                  <div className="routes-list">
                    <h5
                      className="routes-list__title"
                      dangerouslySetInnerHTML={{
                        __html: intl.formatMessage({
                          id: "routes-list-title",
                        }),
                      }}
                    />
                    <ul>
                      {this.state.routesLoaded ? (
                        routes.map((item) => {
                          return (
                            <li className="routes-list__item" key={item.id}>
                              <h5 className="h5__sub routes-list__item-title">
                                {item.title}
                              </h5>
                              <p className="paragraph-2  routes-list__item-text">
                                {item.text}
                              </p>
                            </li>
                          );
                        })
                      ) : (
                        <li>
                          {" "}
                          <div className="spinner-wrap">
                            <Spinner
                              className="spinner"
                              animation="border"
                              role="status"
                            />
                          </div>
                        </li>
                      )}
                    </ul>
                    <p className="paragraph-2 routes-call">
                      <span
                        dangerouslySetInnerHTML={{
                          __html: intl.formatMessage({ id: "routes-call" }),
                        }}
                      />
                      <a href="tel:+35930162727"> 0301/ 6-27-27</a>
                    </p>
                  </div>
                </Col>
                <Col lg={6}>
                  <div className="pe-0 ps-0">
                    <div className="nae-container">
                      <img
                        className="img-fluid"
                        src={imgTraveling}
                        alt="Traveling"
                        itemProp="image"
                      />
                    </div>
                  </div>
                </Col>
              </Row>
            </Container>
          </section>
          <section className="section">
            <Container className="position-relative">
              <Row>
                <InfoColumn
                  title={"thematic-talks-title"}
                  text={"thematic-talks-text"}
                  isSmall={true}
                  columns={2}
                />
              </Row>
            </Container>
          </section>
          <section className="section section-services">
            <Container className="position-relative">
              <Row>
                <InfoColumn
                  title={"offered-services-title"}
                  text={"offered-services-text"}
                  isSmall={true}
                  columns={2}
                />
              </Row>
              <Row>
                <Col xs={12}>
                  <p
                    className={`paragraph-2`}
                    dangerouslySetInnerHTML={{
                      __html: intl.formatMessage({ id: "we-offer" }) + ":",
                    }}
                  />
                </Col>
              </Row>
              <Row>
                <Col xs={12}>
                  <ul className="list-services col-count-3">
                    {this.state.servicesLoaded ? (
                      services.map((item) => {
                        return (
                          <li className="list-services__item" key={item.id}>
                            {item.title};
                          </li>
                        );
                      })
                    ) : (
                      <p className={`paragraph-2`}>Loading...</p>
                    )}
                  </ul>
                </Col>
              </Row>
              <Row>
                <Col>
                  <div className="section-services__card-info section-services__card-info__price-link">
                    <CardInfoLine
                      title={"services-price-card-title"}
                      link={"/prices"}
                      isSmall={true}
                      linkText={"here"}
                    />
                  </div>
                  <div className="section-services__card-info mt-4">
                    <CardInfoLine
                      title={"services-application-card-title"}
                      link={"/administrative/#38"}
                      isSmall={true}
                      linkText={"here"}
                    />
                  </div>
                </Col>
              </Row>
            </Container>
          </section>
        </main>
      </div>
    );
  }
}

const mapStateToProps = (state) => ({
  routes: selectRoutes(state),
  services: selectServices(state),
});

export default withIntl(
  connect(mapStateToProps, (dispatch) => ({
    // unwrap() so a failed request rejects and skips the success callbacks
    fetchRoutes: () => dispatch(fetchRoutes()).unwrap(),
    fetchServices: () => dispatch(fetchServices()).unwrap(),
  }))(Services)
);

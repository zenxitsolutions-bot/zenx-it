import { useEffect, useState, useRef } from "react";
import { createMetaPageTracker } from "./lib/metaPixel.js";
import Navbar from "./components/Navbar.jsx";
import Hero from "./components/Hero.jsx";
import Process from "./components/Process.jsx";
import Services from "./components/Services.jsx";
import Cta from "./components/Cta.jsx";
import Footer from "./components/Footer.jsx";
import EnquiryPage from "./components/EnquiryPage.jsx";
import ThankYouPage from "./components/ThankYouPage.jsx";

function currentLocation() {
  return {
    path: window.location.pathname.replace(/\/+$/, "") || "/",
    search: window.location.search,
  };
}

function isEnquiryPath(path) {
  return path === "/enquiry" || path === "/contact";
}

export default function App() {
  const [{ path, search }, setLocation] = useState(currentLocation);
  const trackPage = useRef(createMetaPageTracker(`${path}${search}`));

  useEffect(() => {
    trackPage.current(`${path}${search}`);
  }, [path, search]);

  useEffect(() => {
    const onPop = () => setLocation(currentLocation());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const enquiry = isEnquiryPath(path);
  const thankYou = path === "/thank-you";

  useEffect(() => {
    if (thankYou) document.title = "Thank you - ZenX IT Solutions";
  }, [thankYou]);

  useEffect(() => {
    document.title = enquiry
      ? "Enquiry — ZenX IT Solutions"
      : "ZenX IT Solutions — Good ideas. Beautifully built.";
    if (!enquiry && window.location.hash) {
      requestAnimationFrame(() => document.querySelector(window.location.hash)?.scrollIntoView());
    }
  }, [enquiry, path]);

  return (
    <div className="site">
      <Navbar enquiry={enquiry || thankYou} />
      {thankYou ? (
        <ThankYouPage />
      ) : enquiry ? (
        <EnquiryPage key={search} />
      ) : (
        <>
          <Hero />
          <Process />
          <Services />
          <Cta />
        </>
      )}
      <Footer />
    </div>
  );
}

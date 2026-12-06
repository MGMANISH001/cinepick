import { useEffect, useState, useRef, useMemo } from "react";
import { ContentRow } from "./components/ContentRow";
import { GenreFilter } from "./components/GenreFilter";
import { HeroCarousel } from "./components/HeroCarousel";
import { Icon } from "./components/Icon";
import { MoodQuiz } from "./components/MoodQuiz";
import { MovieCard } from "./components/MovieCard";
import { MovieModal } from "./components/MovieModal";
import { ProfileGate } from "./components/ProfileGate";
import { SearchPanel } from "./components/SearchPanel";
import { Sidebar } from "./components/Sidebar";
import { TopTenRow } from "./components/TopTenRow";
import { MOVIES, getMovieById } from "./data/movies";
import { getRecommendations, getSimilar, getTrending } from "./lib/recommender";
import { observeReveal, ripple } from "./lib/motion";
import { useProfile, useQuizResult, useWatchlist } from "./store/store";

// ============================================================
// CINEPICK — main application (page composition + bootstrap)
// ============================================================

const BROWSE_PREVIEW_COUNT = 10;

function App() {
  const profile = useProfile();
  const activeId = profile.activeProfile?.id ?? null;
  // Per-profile stores: the watchlist and quiz result are keyed by the
  // active profile id, so Alex / Sam / Jordan never see each other's data.
  const watchlist = useWatchlist(activeId);
  const { quizResult, saveQuiz, clearQuiz } = useQuizResult(activeId);

  const [browseGenres, setBrowseGenres] = useState([]);
  const [openMovie, setOpenMovie] = useState(null);
  const [profileGateOpen, setProfileGateOpen] = useState(false);
  const [browseExpanded, setBrowseExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const heroSlides = useMemo(
      () => [...MOVIES].sort((a, b) => b.rating - a.rating).slice(0, 7),
      []
  );

  const trending = useMemo(() => getTrending(12), []);

  const recommendations = useMemo(() => {
    if (!quizResult && watchlist.likedIds.length === 0) return [];
    const prefs = {
      genres: quizResult?.genres ?? [],
      moods: quizResult?.moods ?? [],
      likedMovieIds: watchlist.likedIds,
    };
    return getRecommendations(prefs, 12);
  }, [quizResult, watchlist.likedIds]);

  const maxRecScore = useMemo(
      () => recommendations.reduce((max, r) => Math.max(max, r.score), 0) || 1,
      [recommendations]
  );

  const browseResults = useMemo(() => {
    return browseGenres.length === 0
        ? MOVIES
        : MOVIES.filter((m) => m.genres.some((g) => browseGenres.includes(g)));
  }, [browseGenres]);

  const browsePreview = browseResults.slice(
      0,
      browseExpanded ? undefined : BROWSE_PREVIEW_COUNT
  );
  const browseTotalMatches = browseResults.length;

  const similarForOpen = useMemo(() => {
    if (!openMovie) return [];
    return getSimilar(openMovie, 6);
  }, [openMovie]);

  const watchlistMovies = useMemo(
      () =>
          watchlist.likedIds
              .map((id) => getMovieById(id))
              .filter(Boolean),
      [watchlist.likedIds]
  );

  // Scroll-reveal wiring: observe every [data-reveal] block whenever the
  // set of dynamic sections can change (watchlist / picks appearing).
  useEffect(() => {
    document.querySelectorAll("[data-reveal]").forEach(observeReveal);
  }, [watchlistMovies.length, recommendations.length, browseExpanded]);

  // Scroll progress bar + back-to-top visibility — DOM-direct (no React
  // state) so scrolling never re-renders the page's 150+ movie cards.
  useEffect(() => {
    const bar = progressRef.current;
    const btn = topBtnRef.current;
    function onScroll() {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      if (bar) bar.style.transform = `scaleX(${ratio})`;
      if (btn)
        btn.classList.toggle(
            "is-visible",
            window.scrollY > window.innerHeight * 1.2
        );
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Keyboard shortcuts for power viewers: Ctrl/Cmd+K toggles search,
  // "/" opens it (ignored while typing in a field).
  useEffect(() => {
    if (!activeId || profileGateOpen) return;
    function onKey(e) {
      const t = e.target;
      const typing =
          !!t &&
          (t.tagName === "INPUT" ||
              t.tagName === "TEXTAREA" ||
              t.isContentEditable);
      if (
          (e.ctrlKey || e.metaKey) &&
          !e.altKey &&
          (e.key === "k" || e.key === "K")
      ) {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        setSearchOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeId, profileGateOpen]);

  // Genre rows — includes "Animation" so the Anime sidebar item has a target.
  const genreRows = useMemo(() => {
    return ["Sci-Fi", "Drama", "Thriller", "Action", "Crime", "Adventure", "Animation"].map((g) => ({
      genre: g,
      movies: MOVIES.filter((m) => m.genres.includes(g)),
    }));
  }, []);

  // Section refs for sidebar nav smooth-scrolling.
  const trendingRef = useRef(null);
  const top10Ref = useRef(null);
  const quizRef = useRef(null);
  const picksRef = useRef(null);
  const browseRef = useRef(null);
  const watchlistRef = useRef(null);
  const genreRowRefs = useRef({});
  const progressRef = useRef(null);
  const topBtnRef = useRef(null);

  function jumpToHome() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function scrollToTop() {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }
  function jumpTo(el) {
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function jumpToTrending() {
    jumpTo(trendingRef.current);
  }
  function jumpToQuiz() {
    jumpTo(quizRef.current);
  }
  function jumpToPicks() {
    jumpTo(picksRef.current);
  }
  function jumpToBrowse() {
    jumpTo(browseRef.current);
  }
  function jumpToWatchlist() {
    jumpTo(watchlistRef.current);
  }
  function jumpToGenreRow(genre) {
    jumpTo(genreRowRefs.current[genre]);
  }

  function handleQuizComplete(result) {
    // Saved under this profile's own key — picks stay private per profile.
    saveQuiz(result);
    // Scroll to the freshly computed "Your Picks" row, NOT the quiz — the
    // quiz sits below it and looks unchanged after completion, which made
    // it seem like the picks never loaded.
    setTimeout(jumpToPicks, 80);
  }
  function handleQuizReset() {
    clearQuiz();
  }

  function toggleGenre(g) {
    setBrowseGenres((prev) =>
        prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    );
    setBrowseExpanded(false);
  }

  // === Profile Gate ===
  if (!profile.activeProfile || profileGateOpen) {
    return <ProfileGate onSelect={() => setProfileGateOpen(false)} />;
  }

  const showSeeAll = !browseExpanded && browseTotalMatches > BROWSE_PREVIEW_COUNT;
  const showShowLess = browseExpanded && browseTotalMatches > BROWSE_PREVIEW_COUNT;

  return (
      <div className="min-h-[100dvh] text-white">
        {/* === SIDEBAR === */}
        <Sidebar
            onJumpHome={jumpToHome}
            onJumpTrending={jumpToTrending}
            onJumpQuiz={jumpToQuiz}
            onJumpBrowse={jumpToBrowse}
            onJumpWatchlist={jumpToWatchlist}
            onJumpGenreRow={jumpToGenreRow}
            onOpenSearch={() => setSearchOpen(true)}
            onCloseSearch={() => setSearchOpen(false)}
            onOpenProfileGate={() => setProfileGateOpen(true)}
            hasWatchlist={watchlistMovies.length > 0}
        />

        {/* === MAIN CONTENT === */}
        <div className="md:pl-20">
          {/* === HERO CAROUSEL === */}
          <HeroCarousel
              slides={heroSlides}
              onPlay={(m) => setOpenMovie(m)}
              onMoreInfo={(m) => setOpenMovie(m)}
              onJumpToQuiz={jumpToQuiz}
          />

          <main className="relative z-10 -mt-8 flex flex-col gap-10 pb-20 sm:-mt-12 sm:gap-16 sm:pb-32">
            {/* === CONTINUE WATCHING === */}
            {watchlistMovies.length > 0 && (
                <ContentRow
                    title="Continue Watching"
                    subtitle="Pick up where you left off — your saved films."
                    badge={
                      <span className="rounded-md bg-blue-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-blue-200">
                  My List
                </span>
                    }
                >
                  {watchlistMovies.map((m) => (
                      <MovieCard
                          key={m.id}
                          movie={m}
                          liked
                          onOpen={setOpenMovie}
                          onToggleLike={watchlist.toggle}
                          variant="compact"
                      />
                  ))}
                </ContentRow>
            )}

            {/* === TRENDING NOW === */}
            <div ref={trendingRef} className="scroll-mt-8">
              <ContentRow
                  title="Trending Now"
                  subtitle="What everyone's talking about this week."
                  badge={<Icon name="Flame" className="h-4 w-4 text-blue-400" />}
              >
                {trending.slice(0, 12).map((m) => (
                    <MovieCard
                        key={m.id}
                        movie={m}
                        liked={watchlist.isLiked(m.id)}
                        onOpen={setOpenMovie}
                        onToggleLike={watchlist.toggle}
                        variant="compact"
                    />
                ))}
              </ContentRow>
            </div>

            {/* === TOP 10 === */}
            <div ref={top10Ref} className="scroll-mt-8">
              <TopTenRow
                  movies={trending}
                  onOpen={setOpenMovie}
                  liked={watchlist.isLiked}
                  onToggleLike={watchlist.toggle}
              />
            </div>

            {/* === YOUR PICKS === */}
            <div ref={picksRef} className="scroll-mt-8">
              {recommendations.length > 0 && (
                  <ContentRow
                      title="Your Picks"
                      subtitle={
                        quizResult
                            ? `Matched against your mood + genre taste${watchlist.likedIds.length > 0 ? " and watchlist" : ""}.`
                            : "Tuned to the films you've saved."
                      }
                      badge={
                        <span className="rounded-md bg-gradient-to-r from-blue-500 to-violet-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-white">
                  For You
                </span>
                      }
                  >
                    {recommendations.map((r) => {
                      const pct = Math.max(50, Math.round((r.score / maxRecScore) * 100));
                      return (
                          <MovieCard
                              key={r.movie.id}
                              movie={r.movie}
                              liked={watchlist.isLiked(r.movie.id)}
                              onOpen={setOpenMovie}
                              onToggleLike={watchlist.toggle}
                              matchPercent={pct}
                              variant="compact"
                              footerExtra={
                                r.reasons.length > 0 ? (
                                    <p className="line-clamp-1 text-[10px] text-blue-300/80">
                                      {r.reasons[0]}
                                    </p>
                                ) : null
                              }
                          />
                      );
                    })}
                  </ContentRow>
              )}
            </div>

            {/* === GENRE ROWS (includes Animation for the Anime nav item) === */}
            {genreRows.map(({ genre, movies }) => (
                <div
                    key={genre}
                    ref={(el) => {
                      genreRowRefs.current[genre] = el;
                    }}
                    className="scroll-mt-8"
                >
                  <ContentRow
                      title={genre}
                      subtitle={`${movies.length} films in the ${genre.toLowerCase()} library.`}
                      badge={<Icon name="Film" className="h-4 w-4 text-zinc-500" />}
                  >
                    {movies.map((m) => (
                        <MovieCard
                            key={m.id}
                            movie={m}
                            liked={watchlist.isLiked(m.id)}
                            onOpen={setOpenMovie}
                            onToggleLike={watchlist.toggle}
                            variant="compact"
                        />
                    ))}
                  </ContentRow>
                </div>
            ))}

            {/* === QUIZ === */}
            <div ref={quizRef} className="scroll-mt-8" data-reveal="">
              <MoodQuiz
                  key={activeId ?? "guest"}
                  initial={quizResult ?? { genres: [], moods: [] }}
                  onComplete={handleQuizComplete}
                  onReset={handleQuizReset}
              />
            </div>

            {/* === BROWSE === */}
            <section
                ref={browseRef}
                data-reveal=""
                data-reveal-stagger="35"
                className="mx-auto w-full max-w-7xl scroll-mt-8 px-4 py-8 sm:px-8"
            >
              <SectionHeading
                  icon={<Icon name="TrendingUp" className="h-5 w-5" />}
                  eyebrow="Browse"
                  title="The whole library"
                  subtitle="Filter by genre to narrow it down. Use the search in the sidebar to jump to a specific title."
              />
              <div className="mb-6 flex flex-col gap-4 sm:mb-8" data-reveal-item="">
                <GenreFilter
                    selected={browseGenres}
                    onToggle={toggleGenre}
                    onClear={() => {
                      setBrowseGenres([]);
                      setBrowseExpanded(false);
                    }}
                />
              </div>

              {browsePreview.length > 0 ? (
                  <BrowseGrid
                      movies={browsePreview}
                      onOpen={setOpenMovie}
                      liked={watchlist.isLiked}
                      onToggleLike={watchlist.toggle}
                  />
              ) : (
                  <div className="rounded-3xl border border-white/10 bg-[#111A2E]/50 p-8 text-center text-zinc-400 sm:p-12">
                    <p className="text-sm">
                      No films match your filters. Try a different genre combination.
                    </p>
                  </div>
              )}

              {showSeeAll && (
                  <div className="mt-8 flex justify-center">
                    <button
                        onClick={(e) => {
                          ripple(e);
                          setBrowseExpanded(true);
                        }}
                        className="ripple-btn inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:border-blue-400/40 hover:bg-blue-500/10"
                    >
                      See All {browseTotalMatches} Films
                      <Icon name="ChevronDown" className="h-4 w-4" />
                    </button>
                  </div>
              )}
              {showShowLess && (
                  <div className="mt-8 flex justify-center">
                    <button
                        onClick={(e) => {
                          ripple(e);
                          setBrowseExpanded(false);
                        }}
                        className="ripple-btn inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:border-blue-400/40 hover:bg-blue-500/10"
                    >
                      Show Less
                      <Icon name="ChevronUp" className="h-4 w-4" />
                    </button>
                  </div>
              )}
            </section>

            {/* === WATCHLIST === */}
            {watchlistMovies.length > 0 && (
                <section
                    ref={watchlistRef}
                    data-reveal=""
                    data-reveal-stagger="35"
                    className="mx-auto w-full max-w-7xl scroll-mt-8 px-4 py-8 sm:px-8"
                >
                  <SectionHeading
                      icon={<Icon name="Heart" className="h-5 w-5" />}
                      eyebrow="My List"
                      title={`${profile.activeProfile?.name ?? "Your"}'s Watchlist`}
                      subtitle="These shape your recommendations. Add or remove films any time — your picks persist across sessions."
                  />
                  <BrowseGrid
                      movies={watchlistMovies}
                      onOpen={setOpenMovie}
                      liked={watchlist.isLiked}
                      onToggleLike={watchlist.toggle}
                  />
                </section>
            )}
          </main>

          {/* === FOOTER === */}
          <footer
              data-reveal=""
              className="mt-auto border-t border-white/10 bg-[#0B1020]/70 pb-[env(safe-area-inset-bottom)] backdrop-blur"
          >
            <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-center text-sm text-zinc-500 sm:flex-row sm:px-8 sm:text-left">
              <div data-reveal-item="" className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:justify-start">
                <div className="grid h-7 w-7 place-items-center rounded-md bg-gradient-to-br from-blue-500 to-violet-500">
                  <Icon name="Film" className="h-4 w-4 text-white" />
                </div>
                <span className="font-display font-bold tracking-tight text-white">CINEPICK</span>
                <span className="text-zinc-600">— a taste-tuned film discovery experience</span>
              </div>
              <p data-reveal-item="" className="max-w-md text-xs sm:max-w-sm sm:text-right">
                Built with React, Tailwind CSS, and anime.js — powered by Vite.
                Profile, watchlist, and recommendations are stored locally in your
                browser only.
              </p>
            </div>
          </footer>
        </div>

        {/* === MODAL === */}
        <MovieModal
            movie={openMovie}
            liked={openMovie ? watchlist.isLiked(openMovie.id) : false}
            onToggleLike={watchlist.toggle}
            similar={similarForOpen}
            onSelectSimilar={(m) => setOpenMovie(m)}
            onOpenChange={(open) => !open && setOpenMovie(null)}
        />

        {/* === SEARCH PANEL === */}
        <SearchPanel
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            onPickMovie={(m) => setOpenMovie(m)}
            liked={watchlist.isLiked}
            onToggleLike={watchlist.toggle}
        />

        {/* === SCROLL PROGRESS + BACK TO TOP === */}
        <div
            ref={progressRef}
            aria-hidden="true"
            className="scroll-progress-bar fixed inset-x-0 top-0 z-[70] h-0.5 bg-gradient-to-r from-blue-500 to-violet-500"
            style={{ transform: "scaleX(0)" }}
        />
        <button
            ref={topBtnRef}
            type="button"
            onClick={scrollToTop}
            aria-label="Back to top"
            className="back-to-top fixed bottom-6 right-6 z-40 grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-[#0B1020]/90 text-zinc-300 shadow-lg shadow-black/40 backdrop-blur transition-colors hover:border-blue-400/50 hover:text-white sm:bottom-8 sm:right-8"
        >
          <Icon name="ChevronUp" className="h-5 w-5" />
        </button>
      </div>
  );
}

/* ---------- Internal helpers ---------- */

function SectionHeading({ icon, eyebrow, title, subtitle }) {
  return (
      <div
          data-reveal=""
          data-reveal-stagger="80"
          className="mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <div
              data-reveal-item=""
              className="mb-2 inline-flex items-center gap-2 rounded-full border border-blue-400/20 bg-blue-500/10 px-3 py-1 text-[11px] uppercase tracking-[0.25em] text-blue-200"
          >
            {icon}
            {eyebrow}
          </div>
          <h2
              data-reveal-item=""
              className="section-underline font-display break-words text-2xl font-bold tracking-tight text-white min-[400px]:text-3xl sm:text-4xl"
          >
            {title}
          </h2>
          <p data-reveal-item="" className="mt-3 max-w-xl text-sm text-zinc-400">{subtitle}</p>
        </div>
      </div>
  );
}

function BrowseGrid({ movies, onOpen, liked, onToggleLike }) {
  return (
      <div
          data-reveal=""
          data-reveal-items="[data-card]"
          data-reveal-stagger="35"
          className="perspective-row grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5"
      >
        {movies.map((m) => (
            <MovieCard
                key={m.id}
                movie={m}
                liked={liked(m.id)}
                onOpen={onOpen}
                onToggleLike={onToggleLike}
            />
        ))}
      </div>
  );
}

export { App, BROWSE_PREVIEW_COUNT, BrowseGrid, SectionHeading };

export default App;
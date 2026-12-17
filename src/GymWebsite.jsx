import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Building2, Check, Clock, LoaderCircle, LockKeyhole, MapPin, Menu, Moon, Phone, Quote, RefreshCw, ShieldAlert, ShieldCheck, Star, Sun, X, Zap } from 'lucide-react';
import { ownerApi } from './api';
import GymPhotoGallery from './GymPhotoGallery';
import GymWebsiteEditor, { GymWebsiteEditing, useGymWebsiteEditor, InlineDescription, InlineList, InlinePhotos, InlineContact, InlineLocation } from './GymWebsiteEditor';
import GymTeam from './GymTeam';
import GymHeroBackground from './GymHeroBackground';
import GymSocialLinks from './GymSocialLinks';
import { GymDetailMap } from './PublicGymDirectory';
import { hasCoordinates } from './directoryUtils';
import { classifyGymSiteUnavailable, LIVE_SITE_RECHECK_INTERVAL_MS } from './gymSiteStatus';

export default function GymWebsite({ gymId }) {
  const [gym, setGym] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const handleSiteUnavailable = useCallback((message) => {
    setGym(null);
    setError(message || '');
    setStatus('unavailable');
  }, []);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    ownerApi.publicGymWebsite(gymId).then((item) => {
      if (!active) return;
      setGym(item || null);
      setError('');
      setStatus(item ? 'ready' : 'missing');
    }).catch((err) => {
      if (!active) return;
      setGym(null);
      setError(err.message || '');
      if (err.status === 404) setStatus('missing');
      else if (err.status === 403) setStatus('unavailable');
      else setStatus('error');
    });
    return () => { active = false; };
  }, [gymId, attempt]);

  // Automatically detect suspension or plan expiry while the live website is open.
  useEffect(() => {
    if (status !== 'ready') return;
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === '1') {
      return;
    }
    let active = true;
    let inFlight = false;
    const recheckStatus = () => {
      if (!active || inFlight) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      inFlight = true;
      ownerApi.publicGymWebsite(gymId).then((item) => {
        if (!active) return;
        if (!item) {
          setGym(null);
          setStatus('missing');
        }
      }).catch((err) => {
        if (!active) return;
        if (err.status === 403) {
          handleSiteUnavailable(err.message);
        } else if (err.status === 404) {
          setGym(null);
          setStatus('missing');
        }
      }).finally(() => {
        inFlight = false;
      });
    };
    const onFocus = () => recheckStatus();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') recheckStatus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(recheckStatus, LIVE_SITE_RECHECK_INTERVAL_MS);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [gymId, status, handleSiteUnavailable]);

  const unavailable = status === 'unavailable' ? classifyGymSiteUnavailable(error) : null;

  useEffect(() => {
    const original = document.title;
    if (gym) document.title = `${gym.name} | Activities, Membership & Contact`;
    else if (unavailable) document.title = `${unavailable.title} | PulseFit`;
    return () => { document.title = original; };
  }, [gym, unavailable]);

  if (status === 'unavailable' && unavailable) {
    const isBilling = unavailable.kind === 'expired' || unavailable.kind === 'unpaid';
    return (
      <main className="gym-site gym-site-state gym-site-unavailable-shell">
        <section className={`gym-site-unavailable-card gym-site-unavailable-${unavailable.kind}`} role="alert" aria-live="assertive">
          <div className="gym-site-unavailable-icon" aria-hidden="true">
            {isBilling ? <AlertTriangle size={34}/> : <ShieldAlert size={34}/>}
          </div>
          <span className="gym-site-alert-badge">{unavailable.badge}</span>
          <h1>{unavailable.title}</h1>
          <p className="gym-site-unavailable-message">{unavailable.message}</p>
          <p className="gym-site-unavailable-hint">{unavailable.hint}</p>
          <div className="gym-site-unavailable-actions">
            <button type="button" className="btn btn-dark" onClick={() => setAttempt((n) => n + 1)}>
              <RefreshCw size={16}/> Check status again
            </button>
            <a className="btn gym-site-secondary" href="/#gyms">
              <ArrowLeft size={16}/> Explore PulseFit gyms
            </a>
          </div>
        </section>
      </main>
    );
  }

  if (status !== 'ready') return <main className="gym-site gym-site-state"><Building2 size={38}/><h1>{status === 'loading' ? 'Opening your gym…' : status === 'missing' ? 'Gym not found' : 'Unable to load this gym'}</h1><p>{status === 'error' ? error : status === 'missing' ? 'This gym may no longer be listed. Explore other gyms on PulseFit.' : 'Getting the latest gym information.'}</p>{status === 'error' ? <button className="btn btn-dark" onClick={() => setAttempt((n) => n + 1)}>Try again</button> : null}<a href="/#gyms"><ArrowLeft size={16}/> Explore PulseFit gyms</a></main>;
  return <GymWebsiteEditing gym={gym} onSaved={setGym}><GymWebsiteContent onSiteUnavailable={handleSiteUnavailable}/></GymWebsiteEditing>;
}

function GymWebsiteContent({ onSiteUnavailable }) {
  const editor = useGymWebsiteEditor();
  const gym = editor.preview;
  const [themeOverride, setThemeOverride] = useState(null);
  const [plansUnlocked, setPlansUnlocked] = useState(Boolean(gym.prices_unlocked));
  const [inquiryPlanId, setInquiryPlanId] = useState(null);
  const savedTheme = gym.website_theme === 'dark' ? 'dark' : 'light';
  const websiteTheme = editor.editing ? savedTheme : themeOverride || savedTheme;
  useEffect(() => {
    const previousTheme = document.documentElement.dataset.theme;
    const previousColorScheme = document.documentElement.style.colorScheme;
    document.documentElement.dataset.theme = websiteTheme;
    document.documentElement.style.colorScheme = websiteTheme;
    return () => {
      if (previousTheme) document.documentElement.dataset.theme = previousTheme;
      else delete document.documentElement.dataset.theme;
      document.documentElement.style.colorScheme = previousColorScheme;
    };
  }, [websiteTheme]);
  useEffect(() => { setPlansUnlocked(Boolean(gym.prices_unlocked)); }, [gym.id, gym.prices_unlocked]);
  const [menuOpen, setMenuOpen] = useState(false);
  const activities = [...new Set(gym.categories || [])];
  const hours = Object.entries(gym.opening_hours || {});
  const directions = hasCoordinates(gym) ? `https://www.google.com/maps/dir/?api=1&destination=${gym.latitude},${gym.longitude}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(gym.address || gym.name)}`;
  const contact = gym.business_phone ? `tel:${gym.business_phone}` : gym.business_email ? `mailto:${gym.business_email}` : '#contact';
  const toggleTheme = () => {
    const nextTheme = websiteTheme === 'dark' ? 'light' : 'dark';
    if (editor.editing) editor.change('website_theme', nextTheme);
    else setThemeOverride(nextTheme);
  };
  return <div className="gym-site" data-gym-theme={websiteTheme}>
    <header className="gym-site-header"><div className="shell gym-site-nav"><a className="gym-site-back" href="/#gyms"><ArrowLeft size={17}/> All PulseFit gyms</a><a href="#gym-home" className="gym-site-brand"><span><Building2 size={22}/></span>{gym.name}</a><button className="gym-site-menu" aria-label="Toggle gym navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X/> : <Menu/>}</button><nav className={menuOpen ? 'open' : ''} aria-label="Gym navigation">{[['about','About'],['reviews','Reviews'],['inquiry','Inquiry'],['activities','Activities'],['facilities','Facilities'],['gallery','Photo Gallery'],['team','Our Team'],['membership','Membership'],['contact','Contact']].map(([id,label]) => <a href={`#${id}`} key={id} onClick={() => setMenuOpen(false)}>{label}</a>)}</nav><button type="button" className="gym-site-theme-toggle" aria-label={`Switch to ${websiteTheme === 'dark' ? 'light' : 'dark'} theme`} aria-pressed={websiteTheme === 'dark'} onClick={toggleTheme}>{websiteTheme === 'dark' ? <Moon size={18}/> : <Sun size={18}/>}<span>{websiteTheme === 'dark' ? 'Dark' : 'Light'} theme</span></button></div></header>
    <main id="gym-home">
      <section className="gym-site-hero"><GymHeroBackground photos={gym.hero_photos}/><div className="shell"><span className="gym-site-kicker">YOUR GYM. YOUR NEXT CHAPTER.</span><h1>{gym.name}</h1>{editor.editing ? <InlineDescription/> : <p>{gym.description || 'A place to build strength, find your rhythm, and work toward your goals.'}</p>}{gym.address ? <div className="gym-site-address"><MapPin size={17}/>{gym.address}</div> : null}<div className="gym-site-actions"><a className="btn gym-site-primary" href={contact}>Contact to join <ArrowRight size={17}/></a><a className="btn gym-site-secondary" href={directions} target="_blank" rel="noreferrer">Get directions <MapPin size={17}/></a></div><small>Listed on PulseFit{gym.verified ? ' · PulseFit verified' : ''}</small><InlinePhotos field="hero_photos" title="Hero backgrounds" max={10}/></div></section>
      <GymRatings ratings={gym.ratings}/><GymMembershipSection gym={gym} editor={editor} plansUnlocked={plansUnlocked} onSelectPlan={setInquiryPlanId}/><GymInquiryForm gym={gym} interestedPlanId={inquiryPlanId} onSiteUnavailable={onSiteUnavailable} onSubmitted={() => { setPlansUnlocked(true); setInquiryPlanId(null); }}/>
      <section className="shell gym-site-section" id="about"><span className="eyebrow">Welcome to {gym.name}</span><h2>Your goals.<br/>Your kind of gym.</h2>{editor.editing ? <InlineDescription/> : <p>{gym.description || 'Get to know the gym, explore its published activities and facilities, and contact the team to find the right membership for you.'}</p>}{gym.gender_policy ? <div className="gym-site-access"><Building2 size={18}/><span>Gym access: {gym.gender_policy.replaceAll('_',' ')}</span></div> : null}</section>
      <section className="gym-site-band" id="activities"><div className="shell gym-site-section"><span className="eyebrow">Find what moves you</span><h2>Activities & training.</h2><p>Explore the activities published by {gym.name}.</p><InlineList field="categories" title="Activity"><div className="gym-site-activities">{activities.length ? activities.map((activity, index) => <article key={activity}><span>{String(index + 1).padStart(2,'0')}</span><h3>{activity}</h3></article>) : <p>Activity details are coming soon. Contact the gym for available classes and training.</p>}</div></InlineList></div></section>
      <section className="shell gym-site-section" id="facilities"><span className="eyebrow">The space to do more</span><h2>Facilities.</h2><InlineList field="facilities" title="Facility"><div className="gym-site-facilities">{gym.facilities?.length ? gym.facilities.map((facility) => <div key={facility}><Check size={19}/>{facility}</div>) : <p>The gym has not published its facilities yet.</p>}</div></InlineList></section>
      <GymPhotoGallery gym={gym}/><GymTeam gym={gym}/>
      <section className="shell gym-site-section" id="contact"><span className="eyebrow">Come say hello</span><h2>Find us. Join us.</h2><div className="gym-site-columns"><div className="gym-site-contact">{editor.editing ? <InlineContact/> : <><h3>{gym.name}</h3><p>{gym.address || 'Contact the gym for its address.'}</p>{gym.business_phone ? <a href={`tel:${gym.business_phone}`}><Phone size={17}/>{gym.business_phone}</a> : null}{gym.business_email ? <a href={`mailto:${gym.business_email}`}>{gym.business_email}</a> : null}{!gym.business_phone && !gym.business_email ? <p>Contact details have not been published yet.</p> : null}<h3><Clock size={19}/> Opening hours</h3>{hours.length ? <dl>{hours.map(([day,value]) => <div key={day}><dt>{day}</dt><dd>{typeof value === 'string' ? value : value?.closed ? 'Closed' : value?.open && value?.close ? `${value.open} – ${value.close}` : 'Contact gym for timings'}</dd></div>)}</dl> : <p>Contact the gym for opening hours.</p>}<a className="btn gym-site-secondary" href={directions} target="_blank" rel="noreferrer">Get directions <MapPin size={16}/></a></>}<GymSocialLinks links={gym.social_links}/></div><div className="gym-site-map-column">{editor.editing ? <InlineLocation/> : null}<div className="gym-site-map"><GymDetailMap gym={gym} onLocationChange={editor.editing && !editor.busy ? (location)=>editor.changeMany(location) : undefined}/></div></div></div></section>
    </main><footer className="gym-site-footer"><div className="shell"><b>{gym.name}</b><GymWebsiteEditor/><a href="/#gyms">Discover more gyms on <strong>PulseFit</strong> <ArrowRight size={14}/></a></div></footer>
  </div>;
}

function GymMembershipSection({ gym, editor, plansUnlocked, onSelectPlan }) {
  const locked = !editor.editing && !plansUnlocked;
  return <section className="gym-site-band" id="membership"><div className="shell gym-site-section"><span className="eyebrow">Find your membership</span><h2>A plan for your goals.</h2><p>Explore the current membership plans at {gym.name}.</p>{editor.editing ? <div className="gym-inline-plan-note"><Check size={17}/><span>Plans stay synced with your gym dashboard. <a href={import.meta.env.VITE_APP_URL || "http://localhost:8081"} target="_blank" rel="noreferrer">Manage membership plans</a></span></div> : null}<div className="gym-website-plan-grid">{gym.membership_plans?.length ? gym.membership_plans.map((plan, planIndex) => <article className={`gym-site-membership ${locked ? 'gym-plan-locked-card' : ''}`} key={plan.id}>{locked && planIndex === 0 ? <><span className="gym-plan-popular">Most Popular</span><Zap className="gym-plan-zap" size={26}/></> : <span>{plan.duration_days} DAYS</span>}<h3>{plan.name}</h3><p>{plan.description || 'A flexible membership built to support your fitness goals.'}</p>{locked ? <div className="gym-plan-price-locked"><LockKeyhole size={16}/> Submit Inquiry to Unlock Price</div> : <strong>{new Intl.NumberFormat('en-IN', {style:'currency',currency:plan.currency,maximumFractionDigits:2}).format(plan.price_cents / 100)}</strong>}<h4>Included plan benefits:</h4><ul>{plan.features.map((feature,index) => <li key={index}><Check size={16}/>{feature}</li>)}</ul>{locked ? <a className="btn gym-plan-unlock" href="#inquiry" onClick={() => onSelectPlan(plan.id)}><LockKeyhole size={16}/> Unlock Plan Details</a> : <a className="btn gym-site-primary" href={gym.business_phone ? `tel:${gym.business_phone}` : gym.business_email ? `mailto:${gym.business_email}?subject=${encodeURIComponent(`Membership inquiry: ${plan.name}`)}` : '#contact'}>Ask about this plan <ArrowRight size={16}/></a>}</article>) : <p>No membership plans have been published yet. Contact the gym for pricing.</p>}</div>{gym.trial_available ? <p>Free trial available ? contact the gym for details.</p> : null}</div></section>;
}

function GymRatings({ ratings }) {
  if (!ratings?.total_reviews) return null;
  return <section className="gym-site-ratings" id="reviews"><div className="shell">
    <div className="gym-rating-intro"><div><span className="eyebrow">Member feedback</span><h2>Real experiences.<br/>Shared by members.</h2><p>Ratings are submitted by registered PulseFit members of this gym.</p></div><div className="gym-rating-score"><strong>{ratings.average_rating.toFixed(1)}</strong><div><div className="gym-stars" aria-label={`${ratings.average_rating} out of 5 stars`}>{[1,2,3,4,5].map((star) => <Star key={star} size={20} fill={star <= Math.round(ratings.average_rating) ? 'currentColor' : 'none'}/>)}</div><b>{ratings.total_reviews} verified review{ratings.total_reviews === 1 ? '' : 's'}</b><span><ShieldCheck size={15}/> From PulseFit members</span></div></div></div>
    <div className="gym-rating-content"><div className="gym-review-grid">{ratings.reviews?.length ? ratings.reviews.map((review) => <article key={review.id} className="gym-review-card"><Quote size={22}/><div className="gym-review-stars">{[1,2,3,4,5].map((star) => <Star key={star} size={15} fill={star <= review.rating ? 'currentColor' : 'none'}/>)}</div><p>{review.feedback}</p><footer><div className="gym-review-avatar">{review.member_label.charAt(0)}</div><span><b>{review.member_label}</b><small>Verified member · {new Date(review.created_at).toLocaleDateString('en-IN',{month:'short',year:'numeric'})}</small></span></footer>{review.owner_reply ? <div className="gym-review-reply"><b>Response from the gym</b><p>{review.owner_reply}</p></div> : null}</article>) : <p className="gym-review-empty">Members have rated this gym, but no written reviews have been shared yet.</p>}</div></div>
  </div></section>;
}

function GymInquiryForm({ gym, interestedPlanId, onSubmitted, onSiteUnavailable }) {
  const [state, setState] = useState({ loading: false, error: '', success: '' });

  const submit = async (event) => {
    event.preventDefault();
    if (state.loading) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setState({ loading: true, error: '', success: '' });
    try {
      await ownerApi.submitGymWebsiteInquiry(gym.id, {
        full_name: String(form.get('full_name') || '').trim(),
        phone: String(form.get('phone') || '').trim(),
        email: String(form.get('email') || '').trim().toLowerCase() || null,
        primary_goal: form.get('primary_goal'),
        interested_plan_id: interestedPlanId || null,
        consent: form.get('consent') === 'on',
        company: String(form.get('company') || '').trim() || null,
      });
      formElement.reset();
      onSubmitted();
      setState({ loading: false, error: '', success: `Thanks — ${gym.name} has received your inquiry and will contact you soon.` });
    } catch (error) {
      if (error.status === 403 && onSiteUnavailable) {
        onSiteUnavailable(error.message);
        return;
      }
      setState({ loading: false, error: error.message || 'Could not send your inquiry. Please try again.', success: '' });
    }
  };

  return <section className="gym-inquiry" id="inquiry" aria-labelledby="gym-inquiry-title"><div className="shell gym-inquiry-layout"><div><span className="eyebrow">Ready when you are</span><h2 id="gym-inquiry-title">Ask {gym.name}<br/>to contact you.</h2><p>Share your details and fitness goal. Your inquiry goes directly to this gym.</p></div><form onSubmit={submit} noValidate><div className="gym-inquiry-fields"><label>Full Name<input name="full_name" required minLength="2" maxLength="180" autoComplete="name" placeholder="Your full name"/></label><label>Mobile Number<input name="phone" required type="tel" minLength="8" maxLength="40" autoComplete="tel" placeholder="e.g. +91 98765 43210"/></label><label>Email Address <small>(optional)</small><input name="email" type="email" maxLength="320" autoComplete="email" placeholder="you@example.com"/></label><label>Primary Goal<select name="primary_goal" required defaultValue=""><option value="" disabled>Select your goal</option><option value="weight_loss">Weight loss</option><option value="muscle_gain">Muscle gain</option><option value="general_fitness">General fitness</option><option value="strength_training">Strength training</option><option value="endurance">Endurance</option><option value="flexibility">Flexibility</option><option value="sports_performance">Sports performance</option><option value="rehabilitation">Rehabilitation</option><option value="other">Other</option></select></label></div><label className="gym-inquiry-consent"><input name="consent" type="checkbox" required/> <span>I agree that {gym.name} may contact me about this inquiry.</span></label><label className="gym-inquiry-honeypot" aria-hidden="true">Company<input name="company" tabIndex="-1" autoComplete="off"/></label>{state.error ? <p className="gym-inquiry-error" role="alert">{state.error}</p> : null}{state.success ? <p className="gym-inquiry-success" role="status"><Check size={18}/>{state.success}</p> : null}<button className="btn gym-site-primary" type="submit" disabled={state.loading}>{state.loading ? <LoaderCircle className="spin" size={18}/> : null}{state.loading ? 'Sending inquiry…' : 'Submit inquiry'} <ArrowRight size={17}/></button></form></div></section>;
}

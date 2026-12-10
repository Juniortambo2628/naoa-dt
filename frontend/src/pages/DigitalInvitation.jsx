import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Calendar, MapPin, CheckCircle2, ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import { useGuestByCode, usePublicSettings, useContent } from '../hooks/useApiHooks';
import InvitationCanvas from '../components/admin/InvitationCanvas';
import { normalizePages } from '../utils/invitationPages';
import { getWeddingInfo, getWeddingDateText } from '../utils/weddingInfo';
import WeatherWidget from '../components/WeatherWidget';
import MapsETA from '../components/MapsETA';
import Loader from '../components/Loader';
import Button from '../components/Button';
import EmergencyNumbers from '../components/EmergencyNumbers';
import GuestQuickActions from '../components/GuestQuickActions';
import LiveEventWidget from '../components/LiveEventWidget';
import DressCodePalette from '../components/DressCodePalette';
import GuestNotices from '../components/GuestNotices';
import CashGiftCard from '../components/CashGiftCard';
import CardReveal from '../components/invite/CardReveal';
import { Monogram, MotifCorner } from '../components/HeritageMotifs';
import InvitationDownloadButton from '../components/InvitationDownloadButton';
import AddToHomeScreenButton from '../components/AddToHomeScreenButton';
import GuestPushCard from '../components/GuestPushCard';
import { saveGuestCode } from '../utils/guestSession';
import { resolveInvitationSections } from '../utils/invitationSections';
import { isAfterWedding, sectionsForPhase, thankYouMessage } from '../utils/weddingPhase';
import AfricaThankYou from '../components/AfricaThankYou';
import InvitePhotos from '../components/invite/InvitePhotos';
import PersonalNote from '../components/invite/PersonalNote';
import SharePhotosPrompt from '../components/invite/SharePhotosPrompt';

const parseTheme = (raw) => {
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(raw); } catch { return null; }
};

export default function DigitalInvitation() {
    const { code } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    
    const { data: guest, isLoading: isGuestLoading, isError: isGuestError } = useGuestByCode(code);
    const { data: settings, isLoading: isSettingsLoading } = usePublicSettings();
    const { data: content, isLoading: isContentLoading } = useContent();

    const isLoading = isGuestLoading || isSettingsLoading || isContentLoading;
    
    const design = settings?.invitation_theme || {
        backgroundColor: '#ffffff',
        accentColor: '#9B4621',
        orientation: 'portrait',
        items: []
    };

    // Which parts of the page the admin has switched on (Settings → Guest Invitation Page).
    // After the wedding: say thank you, lead with the photos, and drop what's
    // done with (RSVP, directions, weather, entry pass...). Gifts stay.
    const after = isAfterWedding(settings, content);
    const show = sectionsForPhase(resolveInvitationSections(settings?.invitation_sections), after);
    const detailCount = [show.when, show.where].filter(Boolean).length;
    const infoCount = [show.map, show.weather].filter(Boolean).length;
    const showRsvpButton = show.rsvp && guest?.rsvp_status === 'pending';

    // Every page of the invitation, flattened for rendering (backward compatible
    // with legacy single-page themes).
    const invitationPages = normalizePages(design);
    // The thank-you card from the designer (after the wedding), if one was made.
    const thankYouDesign = parseTheme(settings?.thank_you_theme);
    const thankYouPages = thankYouDesign ? normalizePages(thankYouDesign) : [];

    // Centralized wedding details (Settings-first, Content Manager fallback).
    const weddingInfo = getWeddingInfo(settings, content);
    const weddingDate = weddingInfo.wedding_date;
    const venueName = weddingInfo.venue_name;
    const venueAddress = weddingInfo.venue_address || 'Kenya';
    const venueLat = weddingInfo.venue_lat || '-1.2921';
    const venueLng = weddingInfo.venue_lng || '36.8219';

    const eventTime = content?.event_details?.content?.time || '2:00 PM';

    const weddingDateText = getWeddingDateText(content, 'en', settings);
    const [dy, dm, dd] = String(weddingDate || '').split('T')[0].split('-');
    const shortDate = dy && dm && dd ? `${dd} · ${dm} · ${dy}` : '';
    const coupleNames = weddingInfo.couple_names;
    const cardSettings = { wedding_date: weddingDate, couple_names: coupleNames, venue_name: venueName, venue_address: venueAddress, venue_lat: venueLat, venue_lng: venueLng };

    const getEventDetails = () => {
        // Parse wedding date (YYYY-MM-DD)
        const dateParts = weddingDate.split('T')[0].split('-');
        const year = dateParts[0];
        const month = dateParts[1];
        const day = dateParts[2];
        
        // Parse event time (e.g., "2:00 PM")
        let hour = 14; // default
        let minute = 0;
        
        if (eventTime) {
            const timeMatch = eventTime.match(/(\d+):(\d+)\s*(AM|PM)/i);
            if (timeMatch) {
                hour = parseInt(timeMatch[1]);
                minute = parseInt(timeMatch[2]);
                const ampm = timeMatch[3].toUpperCase();
                if (ampm === 'PM' && hour < 12) hour += 12;
                if (ampm === 'AM' && hour === 12) hour = 0;
            }
        }
        
        const pad = (n) => n.toString().padStart(2, '0');
        const startStr = `${year}${month}${day}T${pad(hour)}${pad(minute)}00`;
        
        // End time (assume 4 hours duration)
        const endHour = (hour + 4) % 24;
        const endDay = hour + 4 >= 24 ? pad(parseInt(day) + 1) : day;
        const endStr = `${year}${month}${endDay}T${pad(endHour)}${pad(minute)}00`;

        return {
            start: startStr,
            end: endStr,
            title: `${coupleNames}'s Wedding`,
            location: venueName,
            description: "We are so happy to share our special day with you! Please join us for our wedding celebration."
        };
    };

    const downloadIcs = () => {
        const details = getEventDetails();
        const icsContent = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Dinah and Tze Ren Wedding//EN",
            "BEGIN:VEVENT",
            `SUMMARY:${details.title}`,
            `LOCATION:${details.location}`,
            `DESCRIPTION:${details.description}`,
            `DTSTART:${details.start}`,
            `DTEND:${details.end}`,
            "END:VEVENT",
            "END:VCALENDAR"
        ].join("\r\n");

        const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
        const link = document.createElement('a');
        link.href = window.URL.createObjectURL(blob);
        link.setAttribute('download', 'wedding-invitation.ics');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // Notifications can open a section of the invitation (#programme, #directions…):
    // scroll to it once the page has rendered.
    useEffect(() => {
        if (isLoading || !location.hash) return;
        const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    }, [isLoading, location.hash]);

    // Remember the code on this device so the guest isn't asked for it again.
    useEffect(() => {
        if (guest?.unique_code) saveGuestCode(guest.unique_code);
    }, [guest?.unique_code]);

    if (isLoading) return <Loader />;

    if (isGuestError || !guest) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-stone-50 p-6 text-center">
                <div className="bg-white p-8 rounded-3xl shadow-xl max-w-md w-full border border-stone-100">
                    <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6">
                        <Mail className="w-8 h-8" />
                    </div>
                    <h1 className="text-2xl font-bold text-stone-800 mb-2">Invitation Not Found</h1>
                    <p className="text-stone-500 mb-8">We couldn't find an invitation matching that code. Please check your link and try again.</p>
                    <Button variant="secondary" size="lg" fullWidth onClick={() => navigate('/')}>
                        Go to Homepage
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="relative min-h-screen bg-[#FBF8F3] selection:bg-palette-cinnamon/15">
            {/* The couple's mood board: patterned cloth in the corners. */}
            <div className="absolute inset-x-0 top-0 h-[520px] pointer-events-none overflow-hidden" aria-hidden="true">
                <MotifCorner size={300} corner="top-left" opacity={0.35} className="absolute top-0 left-0 w-44 h-44 md:w-[300px] md:h-[300px]" />
                <MotifCorner size={300} corner="top-right" opacity={0.35} className="absolute top-0 right-0 w-44 h-44 md:w-[300px] md:h-[300px]" />
            </div>

            {/* Opening: the guest's card peeks out and pulls up to reveal the details. */}
            {show.envelope && (
                <CardReveal
                    guestName={guest.name}
                    coupleNames={coupleNames}
                    dateText={weddingDateText}
                    venue={venueName}
                />
            )}

            <div className="relative max-w-screen-xl mx-auto px-4 pt-12 pb-32 md:pt-20 md:pb-36 flex flex-col items-center gap-12 lg:flex-row lg:items-start lg:justify-center">
                
                {/* After the wedding: the bride's Africa thank-you card takes the card's place */}
                {after && (
                <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                    className={`${thankYouPages.length ? 'w-full max-w-[460px]' : 'w-[min(78vw,340px)] lg:w-full lg:max-w-[460px]'} lg:sticky lg:top-24 shrink-0 flex flex-col items-center gap-4`}
                >
                    {/* The thank-you card designed in the Invitation Designer, else the Africa visual */}
                    {thankYouPages.length ? thankYouPages.map((pageDesign, idx) => (
                        <div
                            key={pageDesign.id || idx}
                            className="w-full relative shadow-2xl rounded-lg overflow-hidden border border-stone-200"
                            style={{ aspectRatio: pageDesign.orientation === 'landscape' ? '625/500' : '500/625', backgroundColor: pageDesign.backgroundColor || '#ffffff' }}
                        >
                            <InvitationCanvas design={pageDesign} mode="view" guest={guest} weddingSettings={cardSettings} />
                        </div>
                    )) : (
                        <AfricaThankYou dateText={shortDate} message={thankYouMessage(settings)} />
                    )}
                    {thankYouPages.length > 0 && (
                        <InvitationDownloadButton
                            design={thankYouDesign}
                            guest={guest}
                            weddingSettings={cardSettings}
                            label="Save your thank-you card (PDF)"
                            fileLabel="Thank you"
                            fullWidth
                        />
                    )}
                </motion.div>
                )}

                {/* Left Side: The Interactive Card */}
                {show.card && (
                <motion.div 
                    initial={{ opacity: 0, x: -30 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                    className="hidden lg:flex w-full max-w-[625px] flex-col items-center gap-6"
                >
                    {invitationPages.map((pageDesign, idx) => (
                        <div key={pageDesign.id || idx} className="w-full flex flex-col items-center">
                            <div
                                className="w-full relative shadow-2xl rounded-lg overflow-hidden border border-stone-200"
                                style={{
                                    aspectRatio: pageDesign.orientation === 'landscape' ? '625/500' : '500/625',
                                    backgroundColor: pageDesign.backgroundColor || '#ffffff'
                                }}
                            >
                                <InvitationCanvas
                                    design={pageDesign}
                                    mode="view"
                                    guest={guest}
                                    weddingSettings={cardSettings}
                                />
                            </div>
                            <p className="text-center text-stone-400 text-xs mt-3 font-medium uppercase tracking-[0.2em]">
                                {invitationPages.length > 1 ? `Invitation Card — Page ${idx + 1} of ${invitationPages.length}` : 'Invitation Card'}
                            </p>
                        </div>
                    ))}
                </motion.div>
                )}

                {/* Right Side: Welcome & Actions */}
                <motion.div 
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
                    className={`w-full space-y-10 ${show.card || after ? 'max-w-lg' : 'max-w-2xl'}`}
                >
                    <div className={`text-center space-y-4 ${show.card || after ? 'lg:text-left' : ''}`}>
                        <div className={`flex justify-center ${show.card || after ? 'lg:justify-start' : ''}`}>
                            <Monogram
                                size={56}
                                title={coupleNames}
                            />
                        </div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#9A7148]/10 text-[#9A7148] rounded-full text-xs font-bold uppercase tracking-wider mb-2">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {after ? 'With gratitude' : 'Official Invitation'}
                        </div>
                        <h1 className="text-4xl md:text-5xl font-serif text-stone-800 leading-tight">
                            Hi {guest.name}, <br />
                            <span className="text-palette-cinnamon">{after ? 'Thank you!' : "You're Invited!"}</span>
                        </h1>
                        {show.welcome && <p className={`text-lg text-stone-500 leading-relaxed max-w-md mx-auto ${show.card || after ? 'lg:mx-0' : ''}`}>
                            {after
                                ? `Thank you for celebrating with us${guest.checked_in_at ? '' : ', near or far'}. ${thankYouMessage(settings)}`
                                : 'We are so happy to share our special day with you. Please see the details below and kindly let us know if you can join us.'}
                        </p>}
                    </div>

                    {/* A note written for this guest (Guests → Personal message) */}
                    <PersonalNote message={guest.personal_message} coupleNames={coupleNames} after={after} />

                    {/* The photos: first thing after the wedding */}
                    {after && <InvitePhotos after />}

                    {detailCount > 0 && (
                    <div className={`grid grid-cols-1 gap-4 ${detailCount === 2 ? 'md:grid-cols-2' : ''}`}>
                        {show.when && (
                        <div className="bg-white p-6 rounded-2xl border border-palette-light-brown/40 shadow-sm hover:shadow-md transition-shadow group">
                            <div className="w-10 h-10 bg-[#9A7148]/10 text-[#9A7148] rounded-xl flex items-center justify-center mb-4 group-hover:bg-[#9A7148] group-hover:text-white transition-colors">
                                <Calendar className="w-5 h-5" />
                            </div>
                            <h3 className="font-bold text-[#9A7148]! mb-1 italic">When</h3>
                            <p className="text-sm text-stone-500">{weddingDateText}</p>
                        </div>
                        )}
                        {show.where && (
                        <div className="bg-white p-6 rounded-2xl border border-palette-light-brown/40 shadow-sm hover:shadow-md transition-shadow group">
                            <div className="w-10 h-10 bg-[#9A7148]/10 text-[#9A7148] rounded-xl flex items-center justify-center mb-4 group-hover:bg-[#9A7148] group-hover:text-white transition-colors">
                                <MapPin className="w-5 h-5" />
                            </div>
                            <h3 className="font-bold text-[#9A7148]! mb-1 italic">Where</h3>
                            <p className="text-sm text-stone-500">{venueName}</p>
                        </div>
                        )}
                    </div>
                    )}

                    {/* Guest notices: plus-ones, kids, gifts, dress code */}
                    {!after && (
                    <div id="good-to-know" className="scroll-mt-24">
                        <GuestNotices notices={settings?.guest_notices} />
                    </div>
                    )}

                    {/* Cash gift by M-Pesa prompt (or Pay Bill details) */}
                    {show.cashGift && <CashGiftCard guest={guest} settings={settings} />}

                    {(showRsvpButton || show.calendar) && (
                    <div className="pt-4 flex flex-col sm:flex-row gap-4">
                        {/* Only prompt for RSVP while the guest hasn't responded yet. */}
                        {showRsvpButton && (
                            <Button
                                variant="secondary"
                                size="lg"
                                onClick={() => navigate(`/rsvp/${guest.unique_code}`)}
                                className="flex-1"
                            >
                                Respond to RSVP
                                <ChevronRight />
                            </Button>
                        )}

                        {show.calendar && (
                        <div className="flex flex-col gap-2 flex-1">
                            <Button size="lg" icon={Calendar} onClick={downloadIcs}>
                                Add to Calendar
                            </Button>
                        </div>
                        )}
                    </div>
                    )}
                    
                    {show.download && (
                        <InvitationDownloadButton
                            design={design}
                            guest={guest}
                            weddingSettings={cardSettings}
                            fullWidth
                        />
                    )}

                    <AddToHomeScreenButton />

                    <GuestPushCard guestCode={guest.unique_code || code} />

                    {show.rsvp && guest.rsvp_status !== 'pending' && (
                         <motion.div 
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className={`p-4 rounded-xl text-center font-medium ${guest.rsvp_status === 'confirmed' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}
                         >
                            Status: You have already {guest.rsvp_status === 'confirmed' ? 'confirmed' : 'declined'} this invitation.
                         </motion.div>
                    )}

                    {/* Live programme tracker */}
                    {show.programme && <div id="programme" className="scroll-mt-24"><LiveEventWidget
                        programmeVisible={content?.programme_page ? content.programme_page.is_visible !== false && content.programme_page.is_visible !== 0 : false}
                        weddingDate={weddingDate}
                        weddingDateText={weddingDateText}
                    /></div>}

                    {/* Dress code colours */}
                    {show.dressCode && <div id="dress-code" className="scroll-mt-24"><DressCodePalette /></div>}

                    {/* Guest Info Panel: Maps + Weather */}
                    {infoCount > 0 && (
                    <div id="directions" className={`scroll-mt-24 grid grid-cols-1 gap-4 ${infoCount === 2 ? 'md:grid-cols-2' : ''}`}>
                        {show.map && <MapsETA 
                            venueName={venueName}
                            venueAddress={venueAddress}
                            venueLat={venueLat}
                            venueLng={venueLng}
                        />}
                        {show.weather && <WeatherWidget weddingDate={weddingDate} />}
                    </div>
                    )}

                    {!after && <InvitePhotos />}

                    {/* Emergency Numbers */}
                    {show.emergency && <div id="emergency" className="scroll-mt-24"><EmergencyNumbers compact={true} /></div>}

                    {show.signoff && (
                    <div className="pt-8 border-t border-stone-200/60">
                        <p className={`text-stone-400 text-sm text-center italic ${show.card ? 'lg:text-left' : ''}`}>
                            With love, <br />
                            <span className="font-serif text-palette-cinnamon not-italic">{coupleNames}</span>
                        </p>
                    </div>
                    )}
                </motion.div>
            </div>

            <footer className="py-12 border-t border-stone-100 mt-20 text-center">
                <p className="text-stone-400 text-xs uppercase tracking-widest font-medium">
                    {coupleNames} Wedding {new Date(weddingDate).getFullYear()}
                </p>
            </footer>

            {/* Floating quick actions: Where are you · My travel details · Seating chart */}
            {show.quickActions && <GuestQuickActions guestCode={code} guest={guest} settings={settings} after={after} />}

            {/* After the wedding: once, an invitation to add their own photos. */}
            <SharePhotosPrompt guestCode={code} enabled={after} />
        </div>
    );
}

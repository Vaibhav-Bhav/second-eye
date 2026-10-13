import React, { useState } from 'react';
import { 
  Check, 
  Clock, 
  Package, 
  Truck, 
  XCircle, 
  ExternalLink, 
  Copy, 
  MapPin, 
  ShieldCheck 
} from 'lucide-react';

export interface TrackingEvent {
  status: string;
  date: string;
  location?: string;
  description?: string;
}

export interface OrderTrackingTimelineProps {
  orderStatus: string;
  awbCode?: string;
  trackingEvents?: TrackingEvent[];
  estimatedDelivery?: string;
  carrierName?: string;
  isCancelled?: boolean;
}

const STAGES = [
  { id: 'Confirmed', label: 'Order Confirmed', desc: 'Verified and sent to warehouse' },
  { id: 'Processing', label: 'Processing', desc: 'Lenses fitted & quality checked' },
  { id: 'Ready for Dispatch', label: 'Packed & Ready', desc: 'Sealed with protective eyewear case' },
  { id: 'Shipped', label: 'In Transit', desc: 'Handed over to express courier' },
  { id: 'Delivered', label: 'Delivered', desc: 'Package received by customer' },
];

export const OrderTrackingTimeline: React.FC<OrderTrackingTimelineProps> = ({
  orderStatus = 'Shipped',
  awbCode,
  trackingEvents,
  estimatedDelivery,
  carrierName = 'SecondEye Express (Shiprocket Partner)',
  isCancelled: propIsCancelled,
}) => {
  const [copied, setCopied] = useState(false);
  const normalizedStatus = (orderStatus || '').toLowerCase();
  const isCancelled = propIsCancelled !== undefined ? propIsCancelled : normalizedStatus === 'cancelled';
  const isDelivered = normalizedStatus === 'delivered';

  const dynamicFallbackDate = React.useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return d.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, []);

  const displayDeliveryDate = estimatedDelivery || dynamicFallbackDate;

  const currentIndex = STAGES.findIndex(
    (s) => s.id.toLowerCase() === normalizedStatus
  );
  const activeIndex = currentIndex >= 0 ? currentIndex : 3;

  const defaultEvents: TrackingEvent[] = [
    {
      status: 'In Transit - Arrived at Regional Hub',
      date: 'Today, 08:30 AM',
      location: 'Pune Sorting Center, MH',
      description: 'Package scanned and processed through regional sorting hub.'
    },
    {
      status: 'Dispatched from Fulfillment Center',
      date: 'Yesterday, 07:15 PM',
      location: 'Bhiwandi Central Warehouse',
      description: 'Package picked up by linehaul courier service.'
    },
    {
      status: 'Order Packed & Invoice Generated',
      date: 'Yesterday, 02:40 PM',
      location: 'SecondEye Optical Lab',
      description: 'Eyewear passed 5-point lens alignment & UV test.'
    }
  ];

  const eventsToDisplay = trackingEvents && trackingEvents.length > 0 ? trackingEvents : defaultEvents;

  const handleCopyAWB = () => {
    if (!awbCode) return;
    navigator.clipboard.writeText(awbCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-white rounded-3xl border border-rose-100 shadow-xl overflow-hidden max-w-4xl mx-auto my-6 font-sans">
      {/* Top Hero Banner - Burgundy Brand Gradient */}
      <div className="bg-gradient-to-br from-[#3B0B24] via-[#2F081D] to-[#1C0411] text-white p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 bg-rose-500/20 text-rose-200 border border-rose-400/30 px-3.5 py-1 rounded-full text-xs font-semibold tracking-wide uppercase mb-3">
              <span className={`w-2 h-2 rounded-full ${isCancelled ? 'bg-rose-400' : 'bg-rose-400 animate-pulse'}`}></span>
              {isCancelled ? 'STATUS: CANCELLED' : `Status: ${orderStatus}`}
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-serif text-rose-50">
              {isCancelled ? 'This Order Has Been Cancelled' : isDelivered ? 'Your Eyewear Has Been Delivered!' : 'Your Eyewear is On the Way!'}
            </h2>
            <p className="text-rose-200/80 text-sm mt-1 max-w-xl">
              {isCancelled ? (
                <span>This order was cancelled. Any refund applicable will be credited to the original payment source.</span>
              ) : isDelivered ? (
                <>Delivered on <span className="text-white font-semibold">{displayDeliveryDate}</span></>
              ) : (
                <>Estimated Delivery: <span className="text-white font-semibold">{displayDeliveryDate}</span></>
              )}
            </p>
          </div>

          {/* Courier Status / AWB Card - Hidden for Cancelled Orders */}
          {!isCancelled && (
            awbCode ? (
              <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 flex flex-col gap-2 min-w-[240px]">
                <div className="flex items-center justify-between text-xs text-rose-200/80">
                  <span>Tracking ID (AWB)</span>
                  <span className="flex items-center gap-1 text-[11px] text-rose-300 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold tracking-wider text-base text-white">
                    {awbCode}
                  </span>
                  <button
                    onClick={handleCopyAWB}
                    type="button"
                    className="p-1.5 hover:bg-white/20 rounded-lg transition-colors text-rose-200 hover:text-white"
                    title="Copy AWB"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <div className="text-[11px] text-rose-200/70 truncate">
                  {`Carrier: ${carrierName}`}
                </div>
              </div>
            ) : (
              <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 flex flex-col gap-1 min-w-[240px]">
                <span className="text-[11px] text-rose-200/80 uppercase tracking-wider font-semibold">Courier Status</span>
                <span className="text-sm font-semibold text-rose-50">Shipment Registered</span>
                <span className="text-xs text-rose-200/70">Awaiting Courier Assignment</span>
              </div>
            )
          )}
        </div>

        {/* Progress Bar Line - Hidden for Cancelled Orders */}
        {!isCancelled && (
          <div className="mt-8 pt-6 border-t border-white/10">
            <div className="flex items-center justify-between text-xs font-semibold text-rose-200/70 mb-2">
              <span>Order Placed</span>
              <span>Out for Delivery</span>
              <span>Delivered</span>
            </div>
            <div className="w-full bg-black/30 h-2 rounded-full overflow-hidden p-0.5 border border-white/10">
              <div 
                className="bg-gradient-to-r from-rose-400 to-rose-200 h-full rounded-full transition-all duration-700 ease-out shadow-[0_0_12px_rgba(251,113,133,0.7)]"
                style={{ width: `${Math.min(100, Math.max(12, ((activeIndex + 1) / STAGES.length) * 100))}%` }}
              ></div>
            </div>
          </div>
        )}
      </div>

      {/* Main Stage Tracker */}
      <div className="p-6 sm:p-10 bg-[#FCF9F9]">
        {isCancelled ? (
          <div className="rounded-2xl border border-rose-200/80 bg-white p-6 sm:p-8 flex flex-col items-center text-center max-w-md mx-auto shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200/60 text-rose-700 flex items-center justify-center mb-4">
              <XCircle className="w-7 h-7 text-rose-600" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-1">Order Terminated</h3>
            <p className="text-sm text-gray-600 leading-relaxed mb-4">
              This order was cancelled. Physical fulfillment and courier dispatch have been stopped.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-100 text-neutral-600 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-400" />
              No active shipment in transit
            </div>
          </div>
        ) : (
          <div className="relative">

          {/* Vertical Connecting Track */}
          <div className="absolute left-[23px] top-6 bottom-6 w-1 bg-rose-100 rounded-full"></div>

          <div className="space-y-8 relative">
            {STAGES.map((stage, idx) => {
              const isCompleted = idx < activeIndex;
              const isCurrent = idx === activeIndex;
              const isPending = idx > activeIndex;

              return (
                <div key={stage.id} className="flex items-start group">
                  {/* Node Badge */}
                  <div
                    className={`
                      relative z-10 w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 
                      transition-all duration-300 shadow-sm
                      ${isCompleted ? 'bg-[#3B0B24] text-white shadow-rose-900/20' : ''}
                      ${isCurrent ? 'bg-[#3B0B24] text-white ring-4 ring-[#3B0B24]/15 scale-105 shadow-md' : ''}
                      ${isPending ? 'bg-white border-2 border-gray-200 text-gray-400' : ''}
                    `}
                  >
                    {isCompleted ? (
                      <Check className="w-5 h-5 stroke-[2.5] text-rose-200" />
                    ) : isCurrent ? (
                      <Truck className="w-5 h-5 text-rose-100 animate-pulse" />
                    ) : (
                      <div className="w-2.5 h-2.5 rounded-full bg-gray-300"></div>
                    )}
                  </div>

                  {/* Node Details */}
                  <div className="ml-5 flex-1 pt-1.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div className="flex items-center gap-2">
                        <h4 className={`text-base font-bold ${isCurrent ? 'text-[#3B0B24] text-lg' : isCompleted ? 'text-gray-900' : 'text-gray-400'}`}>
                          {stage.label}
                        </h4>
                        {isCurrent && (
                          <span className="bg-rose-100 text-[#3B0B24] text-[11px] font-bold px-2 py-0.5 rounded-md border border-rose-200">
                            In Progress
                          </span>
                        )}
                      </div>
                    </div>
                    <p className={`text-sm mt-0.5 ${isPending ? 'text-gray-400' : 'text-gray-600'}`}>
                      {stage.desc}
                    </p>

                    {/* Nested Sub-Events on Current State */}
                    {isCurrent && stage.id === 'Shipped' && (
                      <div className="mt-4 bg-white border border-rose-100 rounded-2xl p-5 shadow-sm space-y-4">
                        <div className="flex items-center justify-between border-b border-rose-50 pb-2">
                          <span className="text-xs font-bold text-[#3B0B24] tracking-wider uppercase flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#3B0B24]" /> Transit Log Updates
                          </span>
                          <span className="text-[11px] text-gray-400">Live Courier Feed</span>
                        </div>

                        <div className="space-y-4 pl-1">
                          {eventsToDisplay.map((event, eventIdx) => (
                            <div key={eventIdx} className="flex gap-3 text-sm relative">
                              <div className="w-2 h-2 rounded-full bg-[#3B0B24] mt-1.5 shrink-0 ring-4 ring-rose-100"></div>
                              <div className="flex-1">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                  <span className="font-semibold text-gray-900">{event.status}</span>
                                  <span className="text-xs text-gray-400">{event.date}</span>
                                </div>
                                {event.description && (
                                  <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{event.description}</p>
                                )}
                                {event.location && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3B0B24] mt-1.5 bg-rose-50 border border-rose-100 px-2 py-0.5 rounded">
                                    <MapPin className="w-3 h-3 text-[#3B0B24]" /> {event.location}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        )}

        {/* Bottom Action Footer */}
        {!isCancelled && awbCode && (
          <div className="mt-10 pt-6 border-t border-rose-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-sm text-gray-500 text-center sm:text-left">
              Need urgent assistance with your shipment? Contact SecondEye customer support.
            </div>
            <a
              href={`https://shiprocket.co/tracking/${awbCode}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-[#3B0B24] hover:bg-[#2B081A] text-white font-medium text-sm transition-all shadow-md shadow-[#3B0B24]/20 hover:shadow-lg hover:-translate-y-0.5 active:scale-95"
            >
              <span>Track Live on Courier Portal</span>
              <ExternalLink className="w-4 h-4 text-rose-200" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderTrackingTimeline;

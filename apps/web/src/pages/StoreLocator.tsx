import { MapPin, Phone, Clock, ExternalLink } from 'lucide-react';

const branches = [
  {
    id: 1,
    name: 'Second Eye - Viman Nagar',
    address: 'Shop no 3, Ground Floor, Solitaire Business Hub, nearby Neco Garden Road, Clover Park',
    city: 'Viman Nagar, Pune, Maharashtra 411014',
    phone: '+91 70306 54027',
    hours: 'Open Daily • 9:00 AM - 9:30 PM',
    mapQuery: 'Second+Eye+Solitaire+Business+Hub+Viman+Nagar+Pune',
  },
  {
    id: 2,
    name: 'Balaji Opticals - Khadki',
    address: 'Shop No.37, Kohinoor Plaza, Ambedkar Road, Khadki Bazar',
    city: 'Khadki, Pune, Maharashtra 411003',
    phone: '+91 98505 37059',
    hours: 'Open Daily • 9:30 AM - 9:30 PM',
    mapQuery: 'Balaji+opticals+Kohinoor+Plaza+Khadki+Pune',
  },
];

export default function StoreLocator() {
  return (
    <div className="bg-white min-h-screen pb-20">
      {/* Header - Using Dark Burgundy for contrast */}
      <div className="bg-[#3D0324] px-4 py-16 text-center lg:px-8">
        <h1 className="font-display text-4xl font-bold text-white">Find a Store</h1>
        <p className="mt-4 text-white/80 max-w-xl mx-auto">
          Visit either of our Pune branches for a personalized fitting, expert eye tests, or quick repairs.
        </p>
      </div>

      {/* Store Grid - 2 Columns */}
      <div className="mx-auto max-w-5xl px-4 pt-12 lg:px-8">
        <div className="grid gap-8 md:grid-cols-2">
          {branches.map((branch) => (
            <div 
              key={branch.id} 
              className="flex flex-col rounded-2xl border border-neutral-200 bg-white p-6 md:p-8 shadow-sm transition-shadow hover:shadow-md"
            >
              {/* Using Dark Neutral #171717 for headings */}
              <h2 className="font-display text-2xl font-bold text-[#171717] mb-6 border-b border-neutral-200 pb-4">
                {branch.name}
              </h2>
              
              <div className="space-y-4 flex-1">
                <div className="flex items-start gap-3 text-[#262626]">
                  {/* Premium Gold Icons */}
                  <MapPin className="h-5 w-5 shrink-0 text-[#D4AF37] mt-0.5" />
                  <div>
                    <p className="font-medium">{branch.address}</p>
                    <p className="text-sm text-neutral-500 mt-1">{branch.city}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[#262626]">
                  <Phone className="h-5 w-5 shrink-0 text-[#D4AF37]" />
                  <p className="text-sm">{branch.phone}</p>
                </div>

                <div className="flex items-center gap-3 text-[#262626]">
                  <Clock className="h-5 w-5 shrink-0 text-[#D4AF37]" />
                  <p className="text-sm leading-tight">{branch.hours}</p>
                </div>
              </div>

              {/* Deep Burgundy Buttons */}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${branch.mapQuery}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 flex w-full items-center justify-center gap-2 rounded-md border-2 border-[#5A0A2B] py-3 text-sm font-bold text-[#5A0A2B] transition-colors hover:bg-[#5A0A2B] hover:text-white"
              >
                GET DIRECTIONS
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
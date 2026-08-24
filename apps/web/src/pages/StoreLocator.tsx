import { MapPin, Phone, Clock, ExternalLink } from 'lucide-react';

// Mock branches based on your database seed
const branches = [
  {
    id: 1,
    name: 'SecondEye Downtown',
    address: '123 Fashion Street, Near Metro Station',
    city: 'Mumbai, Maharashtra 400001',
    phone: '+91 98765 43210',
    hours: '10:00 AM - 8:00 PM (Open all days)',
    mapQuery: 'Mumbai+Zaveri+Bazaar', // For the free Google Maps deep link
  },
  {
    id: 2,
    name: 'SecondEye North',
    address: '45 Retail Hub, Tech Park Road',
    city: 'Pune, Maharashtra 411001',
    phone: '+91 98765 43211',
    hours: '10:00 AM - 8:00 PM (Closed Tuesdays)',
    mapQuery: 'Pune+Tech+Park',
  },
  {
    id: 3,
    name: 'SecondEye West',
    address: '88 Shopping Arcade, Link Road',
    city: 'Delhi 110001',
    phone: '+91 98765 43212',
    hours: '11:00 AM - 9:00 PM (Open all days)',
    mapQuery: 'Delhi+Karol+Bagh',
  },
];

export default function StoreLocator() {
  return (
    <div className="bg-[#F5F2E8] min-h-screen pb-20">
      {/* Header */}
      <div className="bg-[#3B062C] px-4 py-16 text-center lg:px-8">
        <h1 className="font-display text-4xl font-bold text-[#F5F2E8]">Find a Store</h1>
        <p className="mt-4 text-[#F5F2E8]/70 max-w-xl mx-auto">
          Visit any of our three branches for a personalized fitting, expert eye tests, or quick repairs.
        </p>
      </div>

      {/* Store Grid */}
      <div className="mx-auto max-w-[1440px] px-4 pt-12 lg:px-8">
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {branches.map((branch) => (
            <div key={branch.id} className="flex flex-col rounded-2xl border border-[#3A4A52]/20 bg-[#F5F2E8] p-6 md:p-8 shadow-sm transition-shadow hover:shadow-md">
              <h2 className="font-display text-2xl font-bold text-[#3B062C] mb-6 border-b border-[#3A4A52]/15 pb-4">
                {branch.name}
              </h2>
              
              <div className="space-y-4 flex-1">
                <div className="flex items-start gap-3 text-[#3A4A52]/70">
                  <MapPin className="h-5 w-5 shrink-0 text-[#D4AF37] mt-0.5" />
                  <div>
                    <p className="font-medium text-[#3A4A52]">{branch.address}</p>
                    <p className="text-sm">{branch.city}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[#3A4A52]/70">
                  <Phone className="h-5 w-5 shrink-0 text-[#D4AF37]" />
                  <p className="text-sm">{branch.phone}</p>
                </div>

                <div className="flex items-start gap-3 text-[#3A4A52]/70">
                  <Clock className="h-5 w-5 shrink-0 text-[#D4AF37] mt-0.5" />
                  <p className="text-sm leading-tight">{branch.hours}</p>
                </div>
              </div>

              {/* Free Google Maps Deep Link */}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${branch.mapQuery}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 flex w-full items-center justify-center gap-2 rounded-md border-2 border-[#3B062C] py-3 text-sm font-bold text-[#3B062C] transition-colors hover:bg-[#3B062C]/5"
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
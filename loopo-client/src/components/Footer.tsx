'use client';

import React from 'react';
import { Sparkles, Globe } from 'lucide-react';
import Link from 'next/link';
import { useAppDispatch } from '@/redux/hooks';
import { setActiveTab } from '@/redux/slices/navigationSlice';

// Every footer link used to be a button that only switched an in-memory
// tab, so none of them navigated anywhere.
const linkClass = 'hover:text-emerald-600';

export default function Footer() {
  const dispatch = useAppDispatch();

  return (
    <footer className="bg-white border-t border-slate-100 pt-12 pb-8 mt-16">
      <div className="max-w-[1600px] mx-auto px-4 lg:px-6 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Col 1: Brand Info */}
          <div className="space-y-3">
            <Link
              href="/"
              onClick={() => dispatch(setActiveTab('home'))}
              className="flex items-center gap-2 cursor-pointer"
            >
              <img src="/loopo.png" alt="Loopo" className="h-9 w-auto object-contain" />
            </Link>
            <p className="text-xs text-slate-500 font-medium leading-relaxed max-w-xs">
              Loopo is the smartest way to buy, sell and discover pre-loved items in your city.
            </p>
          </div>

          {/* Col 2: Company */}
          <div className="space-y-2">
            <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">Company</h4>
            <ul className="space-y-1.5 text-xs text-slate-500 font-medium">
              <li><Link href="/info/about" className={linkClass}>About Us</Link></li>
              <li><Link href="/info/careers" className={linkClass}>Careers</Link></li>
              <li><Link href="/info/blog" className={linkClass}>Blog</Link></li>
              <li><Link href="/contact-support" className={linkClass}>Contact Us</Link></li>
            </ul>
          </div>

          {/* Col 3: Support */}
          <div className="space-y-2">
            <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">Support</h4>
            <ul className="space-y-1.5 text-xs text-slate-500 font-medium">
              <li><Link href="/help" className={linkClass}>Help Center</Link></li>
              <li><Link href="/safety" className={linkClass}>Safety Tips</Link></li>
              <li><Link href="/info/terms" className={linkClass}>Terms & Conditions</Link></li>
              <li><Link href="/info/privacy" className={linkClass}>Privacy Policy</Link></li>
            </ul>
          </div>

          {/* Col 4: For Business */}
          <div className="space-y-2">
            <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">For Business</h4>
            <ul className="space-y-1.5 text-xs text-slate-500 font-medium">
              <li><Link href="/info/advertise" className={linkClass}>Advertise on Loopo</Link></li>
              <li><Link href="/info/partner" className={linkClass}>Partner with Us</Link></li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Language */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-100 text-xs text-slate-400 font-medium">
          <div>© 2026 Loopo Inc. All rights reserved.</div>
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-slate-400" />
            <span>English (US)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

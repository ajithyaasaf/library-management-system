import React from 'react';

export default function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200 py-4 px-4 text-center">
      <p className="text-xs sm:text-sm font-bold text-slate-800 tracking-wide">
        Designed and Developed by{' '}
        <a
          href="https://godivatech.com"
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-600 hover:text-blue-700 underline decoration-2 underline-offset-4 font-extrabold transition-colors"
        >
          GodivaTech
        </a>
      </p>
    </footer>
  );
}

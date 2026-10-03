import { createContext, useContext, useState, ReactNode, useEffect } from 'react';

interface BranchContextType {
  selectedBranchId: string;
  setSelectedBranchId: (id: string) => void;
}

const BranchContext = createContext<BranchContextType | undefined>(undefined);

export function BranchProvider({ children }: { children: ReactNode }) {
  const [selectedBranchId, setSelectedBranchIdState] = useState<string>(() => {
    const saved = localStorage.getItem('secondeye_admin_branch');
    return saved || 'ALL';
  });

  const setSelectedBranchId = (id: string) => {
    setSelectedBranchIdState(id);
    localStorage.setItem('secondeye_admin_branch', id);
  };

  return (
    <BranchContext.Provider value={{ selectedBranchId, setSelectedBranchId }}>
      {children}
    </BranchContext.Provider>
  );
}

export const useBranch = () => {
  const context = useContext(BranchContext);
  if (context === undefined || context === null) {
    throw new Error("useBranch must be used within a BranchProvider");
  }
  return context;
};

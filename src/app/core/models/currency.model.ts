export interface Currency {
  id: number;
  name: string;
  symbol?: string;
  code: string;
  decimal_places?: number;
  is_active: boolean;
  selected: boolean;
}

export interface CurrencyType {
  id: number;
  name: string;
  code: string;
}

export interface CurrencyRate {
  id: number;
  currency_id: number;
  rate: number;
  value_from_currency: number;
  value_to_currency: number;
  is_active: boolean;
  currency?: CurrencyType;
}

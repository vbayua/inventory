<?php

namespace App\Enums;

enum ProductionOrderPickStatus: string
{
    case Open = 'open';
    case Confirmed = 'confirmed';
    case PartiallyConfirmed = 'partially_confirmed';
    case Rejected = 'rejected';
    case Withdrawn = 'withdrawn';

    /**
     * Statuses whose rejected part stays held until the Pick is classified.
     *
     * @return array<int, string>
     */
    public static function classifiable(): array
    {
        return [self::Rejected->value, self::PartiallyConfirmed->value];
    }
}

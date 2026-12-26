using FluentValidation;
using UseValidatorExtension.FluentValidation;

namespace RestApi.Auth;

/// <summary>
/// Presence and size only. Whether the pair names a session is deliberately not
/// something a reply can reveal, and the "email" field holds a username of any shape.
/// </summary>
public class LogoutRequestValidator : BaseValidator<LogoutRequest>
{
    public LogoutRequestValidator()
    {
        RuleFor(x => x.RefreshToken)
            .NotEmpty()
            .WithMessage("Refresh token cannot be empty or whitespace.")
            .MaximumLength(200)
            .WithMessage("Refresh token must be at most 200 characters long.");

        RuleFor(x => x.Email)
            .NotEmpty()
            .WithMessage("Email cannot be empty or whitespace.")
            .MaximumLength(256)
            .WithMessage("Email must be at most 256 characters long.");
    }
}

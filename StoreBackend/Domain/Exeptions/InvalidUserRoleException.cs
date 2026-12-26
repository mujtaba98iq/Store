namespace Domain.Exeptions;

public class InvalidUserRoleException(string message) : DomainException(message);
